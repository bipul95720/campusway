import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, FileAudio, Loader2, Search, Upload, X } from 'lucide-react';
import { CampusRoute, SemanticMatchCandidate, SemanticMatchResult } from '../types';
import { MODE_META } from '../data/routes';

interface SmartMatchPanelProps {
  routes: CampusRoute[];
  onInspectRoute: (routeId: string) => void;
}

const SAMPLE_QUERIES = [
  'Wheelchair accessible route with no steep ramps',
  'Fastest low-emission trip late at night',
  'Free campus loop for short trips between classes',
  'Commute where sharing a ride avoids a tough transfer',
];

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

export function SmartMatchPanel({ routes, onInspectRoute }: SmartMatchPanelProps) {
  const [queryText, setQueryText] = useState('');
  const [mediaFile, setMediaFile] = useState<{
    name: string;
    mimeType: string;
    base64: string;
    kind: 'image' | 'audio';
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [matches, setMatches] = useState<SemanticMatchResult[] | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const candidates = useMemo<SemanticMatchCandidate[]>(() => {
    const items: SemanticMatchCandidate[] = [];
    for (const r of routes) {
      items.push({
        id: `route:${r.id}`,
        title: `${r.origin} → ${r.destination}`,
        subtitle: `${r.distanceKm.toFixed(1)} km · ${r.corridorSummary}`,
        text: `${r.origin} to ${r.destination}. ${r.corridorSummary}. ${r.terrainNote}. ${r.evidenceTakeaway} ${r.impracticalTriggerSummary}`,
        routeId: r.id,
      });
      for (const modeKey of ['walking', 'bus', 'shared', 'private'] as const) {
        const m = r.modes[modeKey];
        items.push({
          id: `mode:${r.id}:${modeKey}`,
          title: `${MODE_META[modeKey].name} · ${m.serviceName}`,
          subtitle: `${r.shortLabel} · ${m.stepFree ? 'Step-free' : 'Has stairs/steep grade'} · ${m.distanceKm.toFixed(1)} km`,
          text: `${MODE_META[modeKey].name} on ${r.origin} to ${r.destination}. Service ${m.serviceName}. ${m.accessibilitySummary}. ${m.legsNote}. ${m.impracticalScenarioHint}. Peak walk ${m.schedules.peak.walkMin}m wait ${m.schedules.peak.waitMin}m ride ${m.schedules.peak.rideMin}m. Late wait ${m.schedules.late.waitMin}m.`,
          routeId: r.id,
        });
      }
    }
    return items;
  }, [routes]);

  useEffect(() => {
    setMatches(null);
  }, [routes.length]);

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    if (file.size > 8 * 1024 * 1024) {
      setError('Please choose a file under 8 MB.');
      return;
    }
    const mime = file.type.toLowerCase();
    const isImage = mime === 'image/png' || mime === 'image/jpeg' || mime === 'image/webp';
    const isAudio = mime.startsWith('audio/');
    if (!isImage && !isAudio) {
      setError('Upload a PNG, JPEG, WebP image or an audio clip.');
      return;
    }
    try {
      const base64 = await fileToBase64(file);
      setMediaFile({
        name: file.name,
        mimeType: mime || (isAudio ? 'audio/webm' : 'image/jpeg'),
        base64,
        kind: isImage ? 'image' : 'audio',
      });
    } catch {
      setError('Could not read the selected file.');
    }
  }

  async function runMatch(overrideQuery?: string) {
    const text = (overrideQuery ?? queryText).trim();
    if (!text && !mediaFile) {
      setError('Enter a description or attach an image/audio clip to search.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/search/match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          queryText: text,
          ...(mediaFile
            ? { mediaBase64: mediaFile.base64, mediaMimeType: mediaFile.mimeType }
            : {}),
          candidates: candidates.map((c) => ({ id: c.id, text: c.text })),
        }),
      });
      const data = (await res.json()) as { results?: SemanticMatchResult[]; error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Match failed.');
      }
      setMatches(Array.isArray(data.results) ? data.results.slice(0, 6) : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to search right now.');
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void runMatch();
  }

  const candidateById = useMemo(() => {
    const dict: Record<string, SemanticMatchCandidate> = {};
    for (const c of candidates) dict[c.id] = c;
    return dict;
  }, [candidates]);

  const topScore = matches && matches.length > 0 ? Math.max(matches[0].score, 0.01) : 1;

  return (
    <div className="bg-surface border border-hairline rounded-xl p-5 sm:p-6 space-y-5">
      <div className="space-y-1">
        <h2 className="font-display text-base font-semibold text-ink">
          Semantic & multimodal route match
        </h2>
        <p className="text-xs text-ink-secondary">
          Describe your commute need in plain language — or attach a photo or short voice clip — to
          rank the closest matching campus routes and transport modes.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="e.g., I use a wheelchair and want a short low-emission commute"
              aria-label="Describe the commute option you are looking for"
              className="w-full h-10 pl-9 pr-3 text-sm bg-canvas border border-hairline rounded-lg text-ink placeholder:text-ink-muted/70"
            />
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,audio/*"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="h-10 px-3.5 inline-flex items-center justify-center gap-1.5 text-xs font-medium text-ink-secondary bg-surface-subtle hover:text-ink rounded-lg cursor-pointer shrink-0"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            Attach photo/audio
          </button>
          <button
            type="submit"
            disabled={loading}
            className="h-10 px-4 text-sm font-medium text-white bg-transit hover:bg-transit-hover rounded-lg transition-colors cursor-pointer shrink-0 disabled:opacity-50"
          >
            {loading ? 'Matching…' : 'Match routes'}
          </button>
        </div>

        {mediaFile && (
          <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-transit-soft text-transit rounded-lg text-xs">
            <FileAudio className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="truncate max-w-[260px]">{mediaFile.name}</span>
            <button
              type="button"
              onClick={() => {
                setMediaFile(null);
                if (fileInputRef.current) fileInputRef.current.value = '';
              }}
              aria-label="Remove attachment"
              className="hover:text-ink cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="flex flex-wrap gap-1.5">
          {SAMPLE_QUERIES.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => {
                setQueryText(q);
                void runMatch(q);
              }}
              className="px-2.5 py-1 text-[11px] font-medium text-ink-secondary bg-surface-subtle hover:bg-transit-soft hover:text-transit rounded-md transition-colors cursor-pointer"
            >
              {q}
            </button>
          ))}
        </div>
      </form>

      {error && (
        <div className="p-3 rounded-lg bg-crimson-soft text-crimson-text text-xs">{error}</div>
      )}

      {loading && (
        <div className="py-10 flex items-center justify-center gap-2 text-xs text-ink-muted">
          <Loader2 className="w-4 h-4 animate-spin text-transit" />
          Computing semantic similarity across campus corridors…
        </div>
      )}

      {!loading && matches && matches.length > 0 && (
        <ul className="divide-y divide-hairline border border-hairline rounded-xl overflow-hidden">
          {matches.map((m) => {
            const item = candidateById[m.id];
            if (!item) return null;
            const barPct = Math.max(8, Math.min(100, Math.round((m.score / topScore) * 100)));
            return (
              <li
                key={m.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface hover:bg-canvas/60 transition-colors"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="text-sm font-semibold text-ink truncate">{item.title}</div>
                    <span className="text-xs font-mono text-transit tabular-nums shrink-0">
                      {(m.score * 100).toFixed(1)}% match
                    </span>
                  </div>
                  <div className="text-xs text-ink-muted">{item.subtitle}</div>
                  <div className="h-1.5 bg-surface-subtle rounded-full overflow-hidden max-w-sm">
                    <div
                      className="h-full bg-transit rounded-full transition-all"
                      style={{ width: `${barPct}%` }}
                    />
                  </div>
                </div>
                {item.routeId && (
                  <button
                    type="button"
                    onClick={() => onInspectRoute(item.routeId!)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-transit bg-transit-soft hover:bg-transit hover:text-white rounded-lg transition-colors cursor-pointer shrink-0 self-start sm:self-center"
                  >
                    Open in Compare
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
