import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';
import { WebSocket, WebSocketServer } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Shared default Gemini client (Embeddings & Maps Grounding)
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

// Dedicated v1beta client for Live API (voice, live translate, live transcribe)
const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

// Dedicated v1beta client for pre-recorded Audio Transcription
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/mp3',
  'audio/mpeg',
  'audio/wav',
  'audio/x-wav',
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/m4a',
  'audio/aac',
  'audio/flac',
]);

const ALLOWED_MEDIA_MIMES = new Set([
  ...ALLOWED_AUDIO_MIMES,
  'image/png',
  'image/jpeg',
  'image/webp',
]);

const LANG_CODE_RE = /^[a-z]{2,3}(-[A-Z0-9]{2,4})?$/;
const VOICE_NAME_RE = /^[A-Za-z][A-Za-z0-9_-]{1,40}$/;

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  if (magA === 0 || magB === 0) return 0;
  return dot / (Math.sqrt(magA) * Math.sqrt(magB));
}

function extractEmbeddingVector(res: unknown): number[] {
  const r = res as {
    embeddings?: Array<{ values?: number[] }>;
    embedding?: { values?: number[] };
  };
  const vec = r?.embeddings?.[0]?.values ?? r?.embedding?.values;
  return Array.isArray(vec) ? vec : [];
}

function requireGeminiKey(res: express.Response): boolean {
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: 'Gemini API key is not configured on the server.',
    });
    return false;
  }
  return true;
}

const embeddingCache = new Map<string, number[]>();

function cacheEmbedding(key: string, vec: number[]) {
  if (embeddingCache.size >= 120) {
    const oldest = embeddingCache.keys().next().value;
    if (oldest) embeddingCache.delete(oldest);
  }
  embeddingCache.set(key, vec);
}

const app = express();
app.use(express.json({ limit: '16mb' }));

// Health endpoint
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// Google Maps Grounding via gemini-helium
app.post('/api/maps/grounding', async (req, res) => {
  if (!requireGeminiKey(res)) return;
  try {
    const prompt = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
    if (!prompt || prompt.length > 1000) {
      res.status(400).json({ error: 'Provide a concise query (1–1,000 characters).' });
      return;
    }

    const latRaw = req.body?.latitude;
    const lngRaw = req.body?.longitude;
    const hasCoords =
      typeof latRaw === 'number' &&
      Number.isFinite(latRaw) &&
      latRaw >= -90 &&
      latRaw <= 90 &&
      typeof lngRaw === 'number' &&
      Number.isFinite(lngRaw) &&
      lngRaw >= -180 &&
      lngRaw <= 180;

    const mapsTool: { type: 'google_maps'; latitude?: number; longitude?: number } = hasCoords
      ? { type: 'google_maps', latitude: latRaw, longitude: lngRaw }
      : { type: 'google_maps' };

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      tools: [mapsTool],
      store: false,
    });

    const placesByUrl = new Map<
      string,
      { name?: string; url: string; reviewSnippets?: string[] }
    >();

    for (const step of interaction.steps ?? []) {
      const s = step as Record<string, unknown>;
      if (s.type === 'google_maps_result' && Array.isArray(s.result)) {
        for (const resItem of s.result as Array<Record<string, unknown>>) {
          const places = Array.isArray(resItem.places)
            ? (resItem.places as Array<Record<string, unknown>>)
            : [];
          for (const place of places) {
            const url = typeof place.url === 'string' ? place.url : '';
            if (url && isSafeHttpUrl(url)) {
              const snippets = Array.isArray(place.review_snippets)
                ? (place.review_snippets as unknown[])
                    .map((sn) =>
                      typeof sn === 'string'
                        ? sn
                        : sn && typeof sn === 'object' && 'text' in sn
                          ? String((sn as { text?: unknown }).text ?? '')
                          : ''
                    )
                    .filter(Boolean)
                    .slice(0, 2)
                : undefined;
              placesByUrl.set(url, {
                name: typeof place.name === 'string' ? place.name : undefined,
                url,
                reviewSnippets: snippets && snippets.length > 0 ? snippets : undefined,
              });
            }
          }
        }
      } else if (s.type === 'model_output' && Array.isArray(s.content)) {
        for (const block of s.content as Array<Record<string, unknown>>) {
          if (block.type === 'text' && Array.isArray(block.annotations)) {
            for (const ann of block.annotations as Array<Record<string, unknown>>) {
              const url = typeof ann.url === 'string' ? ann.url : '';
              if (!url || !isSafeHttpUrl(url) || placesByUrl.has(url)) continue;
              if (ann.type === 'place_citation') {
                const snippets = Array.isArray(ann.review_snippets)
                  ? (ann.review_snippets as unknown[])
                      .map((sn) =>
                        typeof sn === 'string'
                          ? sn
                          : sn && typeof sn === 'object' && 'text' in sn
                            ? String((sn as { text?: unknown }).text ?? '')
                            : ''
                      )
                      .filter(Boolean)
                      .slice(0, 2)
                  : undefined;
                placesByUrl.set(url, {
                  name: typeof ann.name === 'string' ? ann.name : undefined,
                  url,
                  reviewSnippets: snippets && snippets.length > 0 ? snippets : undefined,
                });
              } else if (ann.type === 'url_citation') {
                placesByUrl.set(url, {
                  name: typeof ann.title === 'string' ? ann.title : undefined,
                  url,
                });
              }
            }
          }
        }
      }
    }

    res.json({
      markdown: interaction.output_text || 'No grounded answer returned for this query.',
      places: Array.from(placesByUrl.values()).slice(0, 12),
    });
  } catch (err) {
    console.error('Maps grounding error:', err);
    res.status(500).json({
      error: 'Unable to retrieve grounded map results right now. Please try again.',
    });
  }
});

// Semantic & Multimodal Smart Match via gemini-embedding-2
app.post('/api/search/match', async (req, res) => {
  if (!requireGeminiKey(res)) return;
  try {
    const queryText = typeof req.body?.queryText === 'string' ? req.body.queryText.trim() : '';
    const mediaBase64 =
      typeof req.body?.mediaBase64 === 'string' ? req.body.mediaBase64.trim() : '';
    const mediaMimeType =
      typeof req.body?.mediaMimeType === 'string' ? req.body.mediaMimeType.trim().toLowerCase() : '';
    const rawCandidates = Array.isArray(req.body?.candidates) ? req.body.candidates : [];

    if (!queryText && !mediaBase64) {
      res.status(400).json({ error: 'Provide a search description, image, or audio clip.' });
      return;
    }
    if (queryText.length > 1000) {
      res.status(400).json({ error: 'Search query must be 1,000 characters or fewer.' });
      return;
    }
    if (mediaBase64) {
      if (!ALLOWED_MEDIA_MIMES.has(mediaMimeType)) {
        res.status(400).json({ error: 'Unsupported media format. Upload PNG, JPEG, WebP, or audio.' });
        return;
      }
      if (mediaBase64.length > 12_000_000) {
        res.status(400).json({ error: 'Uploaded file is too large (max ~8 MB).' });
        return;
      }
    }

    const candidates = rawCandidates
      .slice(0, 24)
      .filter(
        (c: unknown): c is { id: string; text: string } =>
          Boolean(
            c &&
              typeof c === 'object' &&
              typeof (c as { id?: unknown }).id === 'string' &&
              typeof (c as { text?: unknown }).text === 'string'
          )
      )
      .map((c: { id: string; text: string }) => ({
        id: c.id.slice(0, 80),
        text: c.text.slice(0, 1200),
      }));

    if (candidates.length === 0) {
      res.status(400).json({ error: 'No items supplied to match against.' });
      return;
    }

    const queryContents: Array<string | { inlineData: { data: string; mimeType: string } }> = [];
    if (queryText) queryContents.push(queryText);
    if (mediaBase64 && mediaMimeType) {
      queryContents.push({
        inlineData: { data: mediaBase64, mimeType: mediaMimeType },
      });
    }

    const queryEmbedRes = await ai.models.embedContent({
      model: 'gemini-embedding-2',
      contents: queryContents.length === 1 ? queryContents[0] : queryContents,
    });
    const queryVec = extractEmbeddingVector(queryEmbedRes);
    if (queryVec.length === 0) {
      res.status(502).json({ error: 'Embedding service returned an empty vector.' });
      return;
    }

    const results = await Promise.all(
      candidates.map(async (item: { id: string; text: string }) => {
        const cacheKey = `${item.id}:${item.text}`;
        let vec = embeddingCache.get(cacheKey);
        if (!vec) {
          const itemRes = await ai.models.embedContent({
            model: 'gemini-embedding-2',
            contents: item.text,
          });
          vec = extractEmbeddingVector(itemRes);
          if (vec.length > 0) cacheEmbedding(cacheKey, vec);
        }
        return {
          id: item.id,
          score: Number(cosineSimilarity(queryVec, vec).toFixed(4)),
        };
      })
    );

    results.sort((a, b) => b.score - a.score);
    res.json({ results });
  } catch (err) {
    console.error('Semantic match error:', err);
    res.status(500).json({
      error: 'Unable to run semantic match right now. Please try again.',
    });
  }
});

// Uploaded Audio Transcription via gemini-3.5-transcribe
app.post('/api/audio/transcribe', async (req, res) => {
  if (!requireGeminiKey(res)) return;
  try {
    const audioBase64 =
      typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64.trim() : '';
    const mimeType =
      typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim().toLowerCase() : '';

    if (!audioBase64) {
      res.status(400).json({ error: 'No audio data received.' });
      return;
    }
    if (audioBase64.length > 14_000_000) {
      res.status(400).json({ error: 'Audio file exceeds maximum size (~10 MB).' });
      return;
    }
    const safeMime = ALLOWED_AUDIO_MIMES.has(mimeType) ? mimeType : 'audio/webm';

    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.5-transcribe',
      input: [
        {
          type: 'audio',
          data: audioBase64,
          mime_type: safeMime,
        },
        {
          type: 'text',
          text: 'Transcribe this audio accurately with punctuation.',
        },
      ],
      store: false,
    });

    res.json({
      transcript: interaction.output_text || '',
    });
  } catch (err) {
    console.error('Audio transcription error:', err);
    res.status(500).json({
      error: 'Unable to transcribe this audio file. Please verify the format and try again.',
    });
  }
});

const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true, maxPayload: 512 * 1024 });

function safeSend(ws: WebSocket, payload: Record<string, unknown>) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

async function handleLiveVoice(clientWs: WebSocket, reqUrl: URL) {
  if (!process.env.GEMINI_API_KEY) {
    safeSend(clientWs, { error: 'Gemini API key is not configured.' });
    clientWs.close();
    return;
  }
  const rawVoice = reqUrl.searchParams.get('voice') || 'Zephyr';
  const voiceName = VOICE_NAME_RE.test(rawVoice) ? rawVoice : 'Zephyr';

  let closed = false;
  let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;

  clientWs.on('close', () => {
    closed = true;
    try {
      session?.close();
    } catch {
      // ignore close errors
    }
  });

  try {
    session = await liveAi.live.connect({
      model: 'gemini-4-live',
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName } },
        },
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        systemInstruction:
          'You are the CampusWay commute advisor. Help students and staff compare walking, bus/shuttle, shared rides, and private vehicles across cost, travel time, accessibility (step-free ramps, transfers, walking distance), and CO2e emissions. Give concise, practical, grounded spoken answers without mentioning internal software details.',
      },
      callbacks: {
        onmessage: (message: LiveServerMessage) => {
          const content = message.serverContent;
          if (content?.inputTranscription?.text) {
            safeSend(clientWs, { inputTranscript: content.inputTranscription.text });
          }
          if (content?.outputTranscription?.text) {
            safeSend(clientWs, { outputTranscript: content.outputTranscription.text });
          }
          for (const part of content?.modelTurn?.parts ?? []) {
            if (part.inlineData?.data) {
              safeSend(clientWs, { audio: part.inlineData.data });
            }
          }
          if (content?.interrupted) {
            safeSend(clientWs, { interrupted: true });
          }
          if (content?.turnComplete) {
            safeSend(clientWs, { turnComplete: true });
          }
        },
        onerror: (err) => {
          console.error('Live voice error:', err);
          safeSend(clientWs, { error: 'Live voice session encountered an error.' });
        },
        onclose: () => {
          if (!closed) {
            safeSend(clientWs, { status: 'closed' });
            clientWs.close();
          }
        },
      },
    });

    if (closed) {
      session.close();
      return;
    }

    safeSend(clientWs, { status: 'ready' });

    clientWs.on('message', (raw) => {
      if (!session || closed) return;
      try {
        const msg = JSON.parse(raw.toString()) as { audio?: unknown; text?: unknown };
        if (typeof msg.audio === 'string' && msg.audio.length > 0 && msg.audio.length < 200_000) {
          session.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (typeof msg.text === 'string' && msg.text.trim().length > 0 && msg.text.length <= 1000) {
          session.sendRealtimeInput({ text: msg.text.trim() });
        }
      } catch {
        // drop malformed packets
      }
    });
  } catch (err) {
    console.error('Failed to start live voice session:', err);
    safeSend(clientWs, { error: 'Could not connect to live voice service.' });
    clientWs.close();
  }
}

async function handleLiveTranslate(clientWs: WebSocket, reqUrl: URL) {
  if (!process.env.GEMINI_API_KEY) {
    safeSend(clientWs, { error: 'Gemini API key is not configured.' });
    clientWs.close();
    return;
  }
  const rawLang = reqUrl.searchParams.get('targetLang') || 'es';
  const targetLanguageCode = LANG_CODE_RE.test(rawLang) ? rawLang : 'es';
  const rawVoice = reqUrl.searchParams.get('voice') || '';
  const presetVoice = VOICE_NAME_RE.test(rawVoice) ? rawVoice : '';

  let closed = false;
  let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;

  clientWs.on('close', () => {
    closed = true;
    try {
      session?.close();
    } catch {
      // ignore close errors
    }
  });

  try {
    // Dedicated interpreter pipeline: NO tools, NO thinkingConfig, audio input only.
    session = await liveAi.live.connect({
      model: 'gemini-4-live-translate',
      config: {
        responseModalities: [Modality.AUDIO],
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        translationConfig: {
          targetLanguageCode,
          echoTargetLanguage: false,
        },
        ...(presetVoice
          ? {
              speechConfig: {
                voiceConfig: { prebuiltVoiceConfig: { voiceName: presetVoice } },
              },
            }
          : {}),
      },
      callbacks: {
        onmessage: (message: LiveServerMessage) => {
          const content = message.serverContent;
          if (content?.inputTranscription?.text) {
            safeSend(clientWs, { inputTranscript: content.inputTranscription.text });
          }
          if (content?.outputTranscription?.text) {
            safeSend(clientWs, { outputTranscript: content.outputTranscription.text });
          }
          for (const part of content?.modelTurn?.parts ?? []) {
            if (part.inlineData?.data) {
              safeSend(clientWs, { audio: part.inlineData.data });
            }
          }
          if (content?.interrupted) {
            safeSend(clientWs, { interrupted: true });
          }
        },
        onerror: (err) => {
          console.error('Live translate error:', err);
          safeSend(clientWs, { error: 'Live translation encountered an error.' });
        },
        onclose: () => {
          if (!closed) {
            safeSend(clientWs, { status: 'closed' });
            clientWs.close();
          }
        },
      },
    });

    if (closed) {
      session.close();
      return;
    }

    safeSend(clientWs, { status: 'ready', targetLanguageCode });

    clientWs.on('message', (raw) => {
      if (!session || closed) return;
      try {
        const msg = JSON.parse(raw.toString()) as { audio?: unknown };
        if (typeof msg.audio === 'string' && msg.audio.length > 0 && msg.audio.length < 200_000) {
          session.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        }
      } catch {
        // drop malformed packets
      }
    });
  } catch (err) {
    console.error('Failed to start live translate session:', err);
    safeSend(clientWs, { error: 'Could not connect to live translation service.' });
    clientWs.close();
  }
}

async function handleLiveTranscribe(clientWs: WebSocket) {
  if (!process.env.GEMINI_API_KEY) {
    safeSend(clientWs, { error: 'Gemini API key is not configured.' });
    clientWs.close();
    return;
  }

  let closed = false;
  let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;

  clientWs.on('close', () => {
    closed = true;
    try {
      session?.close();
    } catch {
      // ignore close errors
    }
  });

  try {
    session = await liveAi.live.connect({
      model: 'gemini-3.5-transcribe-live',
      config: {
        responseModalities: [Modality.TEXT],
        inputAudioTranscription: {
          languageCodes: [],
        },
      },
      callbacks: {
        onmessage: (message: LiveServerMessage) => {
          const content = message.serverContent;
          if (content?.interimInputTranscription?.text) {
            safeSend(clientWs, {
              interimTranscript: content.interimInputTranscription.text,
            });
          }
          if (content?.inputTranscription?.text) {
            safeSend(clientWs, {
              transcript: content.inputTranscription.text,
            });
          }
        },
        onerror: (err) => {
          console.error('Live transcribe error:', err);
          safeSend(clientWs, { error: 'Live transcription encountered an error.' });
        },
        onclose: () => {
          if (!closed) {
            safeSend(clientWs, { status: 'closed' });
            clientWs.close();
          }
        },
      },
    });

    if (closed) {
      session.close();
      return;
    }

    safeSend(clientWs, { status: 'ready' });

    clientWs.on('message', (raw) => {
      if (!session || closed) return;
      try {
        const msg = JSON.parse(raw.toString()) as { audio?: unknown };
        if (typeof msg.audio === 'string' && msg.audio.length > 0 && msg.audio.length < 200_000) {
          session.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        }
      } catch {
        // drop malformed packets
      }
    });
  } catch (err) {
    console.error('Failed to start live transcribe session:', err);
    safeSend(clientWs, { error: 'Could not connect to live transcription service.' });
    clientWs.close();
  }
}

server.on('upgrade', (request, socket, head) => {
  const reqUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
  if (
    reqUrl.pathname === '/api/ws/live-voice' ||
    reqUrl.pathname === '/api/ws/live-translate' ||
    reqUrl.pathname === '/api/ws/live-transcribe'
  ) {
    wss.handleUpgrade(request, socket, head, (ws) => {
      if (reqUrl.pathname === '/api/ws/live-voice') {
        void handleLiveVoice(ws, reqUrl);
      } else if (reqUrl.pathname === '/api/ws/live-translate') {
        void handleLiveTranslate(ws, reqUrl);
      } else {
        void handleLiveTranscribe(ws);
      }
    });
  }
});

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`CampusWay server listening on http://localhost:${PORT}`);
  });
}

void startServer();
