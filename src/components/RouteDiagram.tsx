import { Accessibility, AlertTriangle, Check } from 'lucide-react';
import { MODE_META } from '../data/routes';
import { ModeEvaluation } from '../types';

interface RouteDiagramProps {
  mode: ModeEvaluation;
  origin: string;
  destination: string;
  maxTravelMin: number;
}

export function RouteDiagram({ mode, origin, destination, maxTravelMin }: RouteDiagramProps) {
  const meta = MODE_META[mode.mode];
  const stops = mode.schematicStops.length >= 2 ? mode.schematicStops : [origin, destination];

  // SVG schematic layout coordinates
  const width = 680;
  const height = 108;
  const padX = 56;
  const spanX = width - padX * 2;
  const trackY = 44;

  const stopPoints = stops.map((label, idx) => {
    const t = stops.length === 1 ? 0 : idx / (stops.length - 1);
    return { label, x: padX + spanX * t, isEnd: idx === 0 || idx === stops.length - 1 };
  });

  const walkPct = mode.totalMin > 0 ? (mode.walkMin / mode.totalMin) * 100 : 0;
  const waitPct = mode.totalMin > 0 ? (mode.waitMin / mode.totalMin) * 100 : 0;
  const ridePct = mode.totalMin > 0 ? (mode.rideMin / mode.totalMin) * 100 : 0;

  return (
    <div className="bg-surface border border-hairline rounded-xl p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
        <div>
          <h3 className="text-base font-semibold text-ink">
            {meta.name} — {mode.serviceName}
          </h3>
          <p className="text-xs text-ink-muted mt-0.5 tabular-nums">
            {mode.distanceKm.toFixed(1)} km · {mode.departureExample} · {mode.walkDistanceM} m walking ·{' '}
            {mode.transfers === 0 ? 'No transfers' : `${mode.transfers} transfer`}
          </p>
        </div>

        <div className="flex items-center gap-1.5 text-xs font-medium">
          {mode.stepFree ? (
            <span className="inline-flex items-center gap-1 text-transit">
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
              Step-free ({mode.maxGradePct.toFixed(1)}% max grade)
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-crimson-text">
              <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
              Not step-free ({mode.maxGradePct.toFixed(1)}% grade)
            </span>
          )}
        </div>
      </div>

      {/* Schematic inline SVG route path */}
      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[440px] h-auto block"
          role="img"
          aria-label={`Route diagram for ${mode.serviceName} from ${origin} to ${destination}`}
        >
          {/* Base rail/track line */}
          <line
            x1={padX}
            y1={trackY}
            x2={width - padX}
            y2={trackY}
            stroke={mode.status === 'impractical' ? '#DC2626' : meta.colorHex}
            strokeWidth={mode.mode === 'walking' ? 3 : 4}
            strokeDasharray={mode.mode === 'walking' ? '6 5' : undefined}
            strokeLinecap="round"
            opacity={mode.status === 'impractical' ? 0.55 : 0.9}
          />

          {/* Stop nodes & labels */}
          {stopPoints.map((pt, i) => {
            const isTransfer = pt.label.toLowerCase().includes('transfer');
            return (
              <g key={`${pt.label}-${i}`}>
                <circle
                  cx={pt.x}
                  cy={trackY}
                  r={pt.isEnd ? 7.5 : isTransfer ? 6.5 : 5}
                  fill="#FFFFFF"
                  stroke={isTransfer ? '#B45309' : mode.status === 'impractical' ? '#991B1B' : meta.colorHex}
                  strokeWidth={pt.isEnd ? 3 : 2.5}
                />
                {pt.isEnd && (
                  <circle
                    cx={pt.x}
                    cy={trackY}
                    r={2.8}
                    fill={mode.status === 'impractical' ? '#991B1B' : meta.colorHex}
                  />
                )}
                <text
                  x={pt.x}
                  y={trackY + 28}
                  textAnchor={i === 0 ? 'start' : i === stopPoints.length - 1 ? 'end' : 'middle'}
                  fontSize="12"
                  fontWeight={pt.isEnd ? '600' : '500'}
                  fill={pt.isEnd ? '#111817' : '#414D4A'}
                  fontFamily="DM Sans, system-ui, sans-serif"
                >
                  {pt.label}
                </text>
                {pt.isEnd && (
                  <text
                    x={pt.x}
                    y={trackY - 16}
                    textAnchor={i === 0 ? 'start' : 'end'}
                    fontSize="10.5"
                    fontWeight="500"
                    fill="#63706D"
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    {i === 0 ? 'ORIGIN' : 'CAMPUS'}
                  </text>
                )}
                {isTransfer && (
                  <text
                    x={pt.x}
                    y={trackY - 16}
                    textAnchor="middle"
                    fontSize="10.5"
                    fontWeight="500"
                    fill="#92400E"
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    TRANSFER
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Door-to-door time proportion bar */}
      <div className="pt-3 mt-1 border-t border-hairline">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-2">
          <span className="font-medium text-ink-secondary">
            Door-to-door breakdown ({mode.totalMin} min total vs {maxTravelMin} min cap)
          </span>
          <div className="flex items-center gap-4 text-ink-muted font-mono tabular-nums">
            <span>Walk {mode.walkMin}m</span>
            {mode.waitMin > 0 && <span>Wait {mode.waitMin}m</span>}
            {mode.rideMin > 0 && <span>Ride {mode.rideMin}m</span>}
          </div>
        </div>
        <div className="w-full h-2.5 bg-surface-subtle rounded-full overflow-hidden flex">
          {walkPct > 0 && (
            <div
              className="h-full bg-[#3D7A67]"
              style={{ width: `${walkPct}%` }}
              title={`Walk: ${mode.walkMin} min`}
            />
          )}
          {waitPct > 0 && (
            <div
              className="h-full bg-[#D97706]"
              style={{ width: `${waitPct}%` }}
              title={`Wait / transfer: ${mode.waitMin} min`}
            />
          )}
          {ridePct > 0 && (
            <div
              className="h-full"
              style={{ width: `${ridePct}%`, backgroundColor: meta.colorHex }}
              title={`In-vehicle ride: ${mode.rideMin} min`}
            />
          )}
        </div>
        <div className="flex items-center gap-2 mt-2.5 text-xs text-ink-muted">
          <Accessibility className="w-3.5 h-3.5 shrink-0 text-ink-secondary" aria-hidden="true" />
          <span>{mode.accessibilitySummary}</span>
        </div>
      </div>
    </div>
  );
}
