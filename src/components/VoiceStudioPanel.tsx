import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react';
import {
  FileAudio,
  Languages,
  Loader2,
  Mic,
  MicOff,
  Save,
  Send,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import {
  deleteTranscriptFromCloud,
  loadTranscriptsFromCloud,
  saveTranscriptToCloud,
} from '../services/firestoreSync';
import { SavedTranscriptRecord } from '../types';
import {
  downsampleFloat32,
  float32ToPcm16Base64,
  pcm16Base64ToFloat32,
} from '../utils/audio';

export type VoiceMode = 'voice' | 'translate' | 'transcribe';

const TARGET_LANGUAGES = [
  { code: 'es', label: 'Spanish' },
  { code: 'fr', label: 'French' },
  { code: 'zh', label: 'Mandarin Chinese' },
  { code: 'ja', label: 'Japanese' },
  { code: 'ko', label: 'Korean' },
  { code: 'de', label: 'German' },
  { code: 'pt', label: 'Portuguese' },
  { code: 'hi', label: 'Hindi' },
  { code: 'ar', label: 'Arabic' },
  { code: 'it', label: 'Italian' },
  { code: 'vi', label: 'Vietnamese' },
  { code: 'ru', label: 'Russian' },
];

const PRESET_VOICES = ['Zephyr', 'Kore', 'Puck', 'Charon', 'Fenrir'];

function getWsUrl(path: string, params?: Record<string, string>): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const url = new URL(`${proto}//${window.location.host}${path}`);
  if (params) {
    Object.entries(params).forEach(([k, v]) => {
      if (v) url.searchParams.set(k, v);
    });
  }
  return url.toString();
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const str = String(reader.result || '');
      const idx = str.indexOf(',');
      resolve(idx >= 0 ? str.slice(idx + 1) : str);
    };
    reader.onerror = () => reject(new Error('Could not read audio file.'));
    reader.readAsDataURL(file);
  });
}

interface VoiceStudioPanelProps {
  mode: VoiceMode;
}

export function VoiceStudioPanel({ mode }: VoiceStudioPanelProps) {
  const { user, authReady, signInWithGoogle } = useFirebase();

  const [sessionState, setSessionState] = useState<'idle' | 'connecting' | 'active'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [voiceName, setVoiceName] = useState('Zephyr');
  const [targetLang, setTargetLang] = useState('es');
  const [mirrorSpeaker, setMirrorSpeaker] = useState(true);

  const [inputTranscript, setInputTranscript] = useState('');
  const [outputTranscript, setOutputTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [typedMessage, setTypedMessage] = useState('');

  const [uploadingFile, setUploadingFile] = useState(false);
  const [uploadTranscript, setUploadTranscript] = useState('');
  const [uploadFileName, setUploadFileName] = useState('');

  const [savingNote, setSavingNote] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [savedNotes, setSavedNotes] = useState<SavedTranscriptRecord[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const nextStartTimeRef = useRef(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  function stopPlaybackQueue() {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // ignore stopped nodes
      }
    }
    activeSourcesRef.current = [];
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    }
  }

  function playPcm24kChunk(base64Audio: string) {
    if (!outputCtxRef.current) {
      outputCtxRef.current = new AudioContext({ sampleRate: 24000 });
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    }
    const ctx = outputCtxRef.current;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const floats = pcm16Base64ToFloat32(base64Audio);
    if (floats.length === 0) return;
    const buffer = ctx.createBuffer(1, floats.length, 24000);
    buffer.getChannelData(0).set(floats);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    const startAt = Math.max(ctx.currentTime + 0.02, nextStartTimeRef.current);
    source.start(startAt);
    nextStartTimeRef.current = startAt + buffer.duration;
    activeSourcesRef.current.push(source);
    source.onended = () => {
      activeSourcesRef.current = activeSourcesRef.current.filter((n) => n !== source);
    };
  }

  function stopSession() {
    try {
      wsRef.current?.close();
    } catch {
      // ignore
    }
    wsRef.current = null;
    processorRef.current?.disconnect();
    processorRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (inputCtxRef.current) {
      void inputCtxRef.current.close();
      inputCtxRef.current = null;
    }
    stopPlaybackQueue();
    setSessionState('idle');
    setInterimTranscript('');
  }

  useEffect(() => {
    stopSession();
    setError(null);
    setSaveMessage(null);
    return () => {
      stopSession();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) {
      setSavedNotes([]);
      return;
    }
    let cancelled = false;
    void loadTranscriptsFromCloud(user.uid)
      .then((items) => {
        if (!cancelled) setSavedNotes(items);
      })
      .catch((err) => console.error('Failed to load saved transcripts:', err));
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  async function startSession() {
    setError(null);
    setSaveMessage(null);
    setSessionState('connecting');

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setError('Microphone permission is required. Please allow microphone access and try again.');
      setSessionState('idle');
      return;
    }
    streamRef.current = stream;

    const wsPath =
      mode === 'voice'
        ? '/api/ws/live-voice'
        : mode === 'translate'
          ? '/api/ws/live-translate'
          : '/api/ws/live-transcribe';

    const params: Record<string, string> = {};
    if (mode === 'voice') {
      params.voice = voiceName;
    } else if (mode === 'translate') {
      params.targetLang = targetLang;
      if (!mirrorSpeaker) params.voice = voiceName;
    }

    const ws = new WebSocket(getWsUrl(wsPath, params));
    wsRef.current = ws;

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as {
          status?: string;
          error?: string;
          audio?: string;
          inputTranscript?: string;
          outputTranscript?: string;
          interimTranscript?: string;
          transcript?: string;
          interrupted?: boolean;
        };

        if (msg.error) {
          setError(msg.error);
          stopSession();
          return;
        }
        if (msg.status === 'ready') {
          setSessionState('active');
          void startMicStreaming(ws, stream);
        }
        if (msg.status === 'closed') {
          stopSession();
        }
        if (msg.interrupted) {
          stopPlaybackQueue();
        }
        if (msg.audio && mode !== 'transcribe') {
          playPcm24kChunk(msg.audio);
        }
        if (msg.inputTranscript) {
          setInputTranscript((prev) => `${prev}${prev ? ' ' : ''}${msg.inputTranscript}`.slice(-10000));
        }
        if (msg.outputTranscript) {
          setOutputTranscript((prev) =>
            `${prev}${prev ? ' ' : ''}${msg.outputTranscript}`.slice(-10000)
          );
        }
        if (msg.interimTranscript !== undefined) {
          setInterimTranscript(msg.interimTranscript);
        }
        if (msg.transcript) {
          setInputTranscript((prev) => `${prev}${prev ? ' ' : ''}${msg.transcript}`.slice(-10000));
          setInterimTranscript('');
        }
      } catch {
        // ignore malformed message
      }
    };

    ws.onerror = () => {
      setError('Could not connect to the live audio session.');
      stopSession();
    };

    ws.onclose = () => {
      if (wsRef.current === ws) {
        stopSession();
      }
    };
  }

  async function startMicStreaming(ws: WebSocket, stream: MediaStream) {
    try {
      const ctx = new AudioContext({ sampleRate: 16000 });
      inputCtxRef.current = ctx;
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      const source = ctx.createMediaStreamSource(stream);
      const processor = ctx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;

      processor.onaudioprocess = (event) => {
        if (ws.readyState !== WebSocket.OPEN) return;
        const raw = event.inputBuffer.getChannelData(0);
        const resampled =
          ctx.sampleRate !== 16000 ? downsampleFloat32(raw, ctx.sampleRate, 16000) : raw;
        const base64 = float32ToPcm16Base64(resampled);
        ws.send(JSON.stringify({ audio: base64 }));
      };

      source.connect(processor);
      processor.connect(ctx.destination);
    } catch {
      setError('Audio capture could not start in this browser.');
      stopSession();
    }
  }

  function handleSendText(e: FormEvent) {
    e.preventDefault();
    const text = typedMessage.trim();
    if (!text || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(JSON.stringify({ text }));
    setInputTranscript((prev) => `${prev}${prev ? '\n' : ''}${text}`.slice(-10000));
    setTypedMessage('');
  }

  async function handleFileUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setError('Please upload an audio file under 10 MB.');
      return;
    }
    setUploadingFile(true);
    setError(null);
    setUploadFileName(file.name);
    try {
      const base64 = await fileToBase64(file);
      const res = await fetch('/api/audio/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64: base64,
          mimeType: file.type || 'audio/webm',
        }),
      });
      const data = (await res.json()) as { transcript?: string; error?: string };
      if (!res.ok) throw new Error(data.error || 'Transcription failed.');
      setUploadTranscript(data.transcript || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to transcribe audio file.');
    } finally {
      setUploadingFile(false);
    }
  }

  async function handleSaveNote() {
    if (!user) {
      void signInWithGoogle();
      return;
    }
    const primaryText =
      mode === 'transcribe' && uploadTranscript
        ? `${inputTranscript}${inputTranscript ? '\n\n' : ''}${uploadTranscript}`.trim()
        : inputTranscript.trim() || outputTranscript.trim();

    if (!primaryText) {
      setSaveMessage('Record or upload something first before saving.');
      return;
    }

    setSavingNote(true);
    setSaveMessage(null);
    try {
      const titleMap: Record<VoiceMode, string> = {
        voice: 'Voice advisor session',
        translate: `Translation (${TARGET_LANGUAGES.find((l) => l.code === targetLang)?.label || targetLang})`,
        transcribe: uploadFileName ? `Transcript · ${uploadFileName}` : 'Live transcript',
      };
      const saved = await saveTranscriptToCloud(user.uid, {
        kind: mode,
        title: titleMap[mode],
        languageCode: mode === 'translate' ? targetLang : undefined,
        text: primaryText,
        translationText: mode === 'translate' && outputTranscript.trim() ? outputTranscript.trim() : undefined,
      });
      setSavedNotes((prev) => [saved, ...prev]);
      setSaveMessage('Saved to your CampusWay account.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save note.');
    } finally {
      setSavingNote(false);
    }
  }

  async function handleDeleteNote(id: string) {
    if (!user) return;
    try {
      await deleteTranscriptFromCloud(user.uid, id);
      setSavedNotes((prev) => prev.filter((n) => n.transcriptId !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete note.');
    }
  }

  const filteredNotes = savedNotes.filter((n) => n.kind === mode);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <section className="lg:col-span-8 bg-surface border border-hairline rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-base font-semibold text-ink flex items-center gap-2">
              {mode === 'voice' && <Mic className="w-4 h-4 text-transit" aria-hidden="true" />}
              {mode === 'translate' && <Languages className="w-4 h-4 text-transit" aria-hidden="true" />}
              {mode === 'transcribe' && <FileAudio className="w-4 h-4 text-transit" aria-hidden="true" />}
              {mode === 'voice' && 'Voice commute advisor'}
              {mode === 'translate' && 'Live speech-to-speech translator'}
              {mode === 'transcribe' && 'Live & uploaded audio transcription'}
            </h2>
            <p className="text-xs text-ink-secondary">
              {mode === 'voice' &&
                'Talk through route trade-offs, emissions, or accessibility questions hands-free.'}
              {mode === 'translate' &&
                'Speak naturally in one language and hear real-time translated speech across 12+ campus languages.'}
              {mode === 'transcribe' &&
                'Stream your microphone for real-time speech-to-text, or upload a recorded memo to transcribe.'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {sessionState === 'idle' ? (
              <button
                type="button"
                onClick={() => void startSession()}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-transit hover:bg-transit-hover rounded-lg transition-colors cursor-pointer"
              >
                <Mic className="w-4 h-4" aria-hidden="true" />
                Start {mode === 'translate' ? 'translating' : mode === 'transcribe' ? 'listening' : 'conversation'}
              </button>
            ) : (
              <button
                type="button"
                onClick={stopSession}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-crimson-text bg-crimson-soft hover:bg-crimson-soft/80 rounded-lg transition-colors cursor-pointer"
              >
                {sessionState === 'connecting' ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                )}
                {sessionState === 'connecting' ? 'Connecting…' : 'Stop'}
              </button>
            )}
          </div>
        </div>

        {/* Mode-specific controls */}
        <div className="flex flex-wrap items-center gap-4 pb-4 border-b border-hairline text-xs">
          {mode === 'voice' && (
            <label className="flex items-center gap-2 text-ink-secondary">
              <span>Advisor voice:</span>
              <select
                value={voiceName}
                onChange={(e) => setVoiceName(e.target.value)}
                disabled={sessionState !== 'idle'}
                className="h-8 px-2.5 bg-canvas border border-hairline rounded-md text-ink"
              >
                {PRESET_VOICES.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          )}

          {mode === 'translate' && (
            <>
              <label className="flex items-center gap-2 text-ink-secondary">
                <span>Translate to:</span>
                <select
                  value={targetLang}
                  onChange={(e) => setTargetLang(e.target.value)}
                  disabled={sessionState !== 'idle'}
                  className="h-8 px-2.5 bg-canvas border border-hairline rounded-md text-ink"
                >
                  {TARGET_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="inline-flex items-center gap-2 text-ink-secondary cursor-pointer">
                <input
                  type="checkbox"
                  checked={mirrorSpeaker}
                  onChange={(e) => setMirrorSpeaker(e.target.checked)}
                  disabled={sessionState !== 'idle'}
                  className="accent-transit"
                />
                Mirror speaker voice
              </label>

              {!mirrorSpeaker && (
                <select
                  aria-label="Translation preset voice"
                  value={voiceName}
                  onChange={(e) => setVoiceName(e.target.value)}
                  disabled={sessionState !== 'idle'}
                  className="h-8 px-2.5 bg-canvas border border-hairline rounded-md text-ink"
                >
                  {PRESET_VOICES.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              )}
            </>
          )}

          {mode === 'transcribe' && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*"
                onChange={(e) => void handleFileUpload(e)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingFile}
                className="h-8 px-3 inline-flex items-center gap-1.5 font-medium text-ink-secondary bg-surface-subtle hover:text-ink rounded-md cursor-pointer disabled:opacity-60"
              >
                {uploadingFile ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                {uploadingFile ? 'Transcribing file…' : 'Upload audio file'}
              </button>
              <span className="text-ink-muted">Automatic language detection enabled</span>
            </>
          )}

          <div className="ml-auto flex items-center gap-2">
            {(inputTranscript || outputTranscript || uploadTranscript) && (
              <button
                type="button"
                onClick={() => {
                  setInputTranscript('');
                  setOutputTranscript('');
                  setInterimTranscript('');
                  setUploadTranscript('');
                  setUploadFileName('');
                  setSaveMessage(null);
                }}
                className="text-ink-muted hover:text-ink cursor-pointer"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleSaveNote()}
              disabled={savingNote}
              className="inline-flex items-center gap-1.5 h-8 px-3 font-medium text-transit bg-transit-soft hover:bg-transit hover:text-white rounded-md transition-colors cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
              {user ? (savingNote ? 'Saving…' : 'Save note') : 'Sign in to save'}
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-crimson-soft text-crimson-text text-xs flex items-center gap-2">
            <MicOff className="w-4 h-4 shrink-0" aria-hidden="true" />
            {error}
          </div>
        )}

        {saveMessage && (
          <div className="p-2.5 rounded-lg bg-transit-soft text-transit text-xs">{saveMessage}</div>
        )}

        {/* Transcript display */}
        <div
          className={`grid gap-4 ${mode === 'transcribe' ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'}`}
        >
          <div className="rounded-lg border border-hairline bg-canvas/60 p-4 min-h-[200px] space-y-2">
            <div className="text-[11px] font-semibold text-ink-muted uppercase tracking-wider">
              {mode === 'translate' ? 'Spoken input' : mode === 'transcribe' ? 'Live transcript' : 'You said'}
            </div>
            <p className="text-sm text-ink whitespace-pre-wrap leading-relaxed">
              {inputTranscript || (
                <span className="text-ink-muted">
                  {sessionState === 'active'
                    ? 'Listening… speak into your microphone.'
                    : 'Transcript will appear here when you start.'}
                </span>
              )}
              {interimTranscript && (
                <span className="text-ink-muted italic"> {interimTranscript}</span>
              )}
            </p>
          </div>

          {mode !== 'transcribe' && (
            <div className="rounded-lg border border-hairline bg-transit-soft/35 p-4 min-h-[200px] space-y-2">
              <div className="text-[11px] font-semibold text-transit uppercase tracking-wider">
                {mode === 'translate' ? 'Translated output' : 'Advisor reply'}
              </div>
              <p className="text-sm text-ink whitespace-pre-wrap leading-relaxed">
                {outputTranscript || (
                  <span className="text-ink-muted">
                    {mode === 'translate'
                      ? 'Translated speech and text will appear here.'
                      : 'Spoken replies and captions will appear here.'}
                  </span>
                )}
              </p>
            </div>
          )}
        </div>

        {mode === 'transcribe' && (uploadTranscript || uploadFileName) && (
          <div className="rounded-lg border border-hairline bg-canvas/60 p-4 space-y-2">
            <div className="text-[11px] font-semibold text-ink-muted uppercase tracking-wider">
              Uploaded file · {uploadFileName}
            </div>
            <p className="text-sm text-ink whitespace-pre-wrap leading-relaxed">
              {uploadTranscript || 'No speech detected in the uploaded clip.'}
            </p>
          </div>
        )}

        {mode === 'voice' && sessionState === 'active' && (
          <form onSubmit={handleSendText} className="flex gap-2 pt-2 border-t border-hairline">
            <input
              type="text"
              value={typedMessage}
              onChange={(e) => setTypedMessage(e.target.value)}
              placeholder="Or type a quick question to the advisor…"
              className="flex-1 h-9 px-3 text-sm bg-canvas border border-hairline rounded-lg text-ink placeholder:text-ink-muted/70"
            />
            <button
              type="submit"
              disabled={!typedMessage.trim()}
              aria-label="Send message"
              className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-medium text-white bg-transit hover:bg-transit-hover rounded-lg cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              Send
            </button>
          </form>
        )}
      </section>

      {/* Right: Saved notes */}
      <aside className="lg:col-span-4 bg-surface border border-hairline rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-ink">Saved notes</h3>
          <span className="text-[11px] text-ink-muted tabular-nums">{filteredNotes.length}</span>
        </div>

        {!user ? (
          <div className="p-4 rounded-lg bg-canvas border border-dashed border-hairline space-y-2.5 text-xs text-ink-secondary">
            <p>Sign in with Google to sync saved transcripts, translations, and custom routes across devices.</p>
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="px-3 py-1.5 font-medium text-white bg-transit hover:bg-transit-hover rounded-md cursor-pointer"
            >
              Sign in with Google
            </button>
          </div>
        ) : filteredNotes.length === 0 ? (
          <p className="text-xs text-ink-muted py-4">
            No saved {mode === 'voice' ? 'conversations' : mode === 'translate' ? 'translations' : 'transcripts'} yet.
          </p>
        ) : (
          <ul className="divide-y divide-hairline border border-hairline rounded-lg overflow-hidden max-h-[380px] overflow-y-auto">
            {filteredNotes.map((note) => (
              <li key={note.transcriptId} className="p-3 bg-canvas/40 space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="text-xs font-semibold text-ink">{note.title}</div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteNote(note.transcriptId)}
                    aria-label="Delete saved note"
                    className="text-ink-muted hover:text-crimson-text cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-xs text-ink-secondary line-clamp-3">{note.text}</p>
                {note.translationText && (
                  <p className="text-xs text-transit line-clamp-2">{note.translationText}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}
