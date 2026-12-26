import {
  AlertCircle,
  AlertTriangle,
  Car,
  CheckCircle2,
  Footprints,
  Info,
  SlidersHorizontal,
  Trash2,
  Users,
  Bus,
} from 'lucide-react';
import { MODE_META } from '../data/routes';
import {
  AccessibilityConstraints,
  CampusRoute,
  DepartureWindow,
  ModeEvaluation,
  RouteComparisonResult,
  TransportMode,
  TripScope,
} from '../types';
import { formatCurrency, formatEmissions, getScopeLabel } from '../utils/emissions';
import { EstimateBreakdown } from './EstimateBreakdown';
import { RouteDiagram } from './RouteDiagram';

interface ComparisonPanelProps {
  routes: CampusRoute[];
  selectedRouteId: string;
  onSelectRoute: (routeId: string) => void;
  onDeleteCustomRoute: (routeId: string) => void;
  departureWindow: DepartureWindow;
  onChangeDeparture: (window: DepartureWindow) => void;
  scope: TripScope;
  onChangeScope: (scope: TripScope) => void;
  constraints: AccessibilityConstraints;
  onChangeConstraints: (next: AccessibilityConstraints) => void;
  comparison: RouteComparisonResult;
  selectedMode: TransportMode;
  onSelectMode: (mode: TransportMode) => void;
  onNavigateFactors: () => void;
}

const DEPARTURE_OPTIONS: { id: DepartureWindow; label: string; time: string }[] = [
  { id: 'peak', label: 'Peak', time: '08:30' },
  { id: 'midday', label: 'Midday', time: '12:30' },
  { id: 'late', label: 'Late evening', time: '21:45' },
];

const SCOPE_OPTIONS: { id: TripScope; label: string }[] = [
  { id: 'one-way', label: 'One-way' },
  { id: 'round-trip', label: 'Round trip' },
  { id: 'weekly', label: 'Weekly' },
];

const WALK_CAP_OPTIONS = [
  { value: 250, label: '250 m max' },
  { value: 500, label: '500 m max' },
  { value: 1000, label: '1,000 m max' },
  { value: 20000, label: 'Any walk distance' },
];

function ModeIcon({ mode, className }: { mode: TransportMode; className?: string }) {
  if (mode === 'walking') return <Footprints className={className} aria-hidden="true" />;
  if (mode === 'bus') return <Bus className={className} aria-hidden="true" />;
  if (mode === 'shared') return <Users className={className} aria-hidden="true" />;
  return <Car className={className} aria-hidden="true" />;
}

function StatusLabel({ mode }: { mode: ModeEvaluation }) {
  if (mode.status === 'recommended') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-transit whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        Recommended
      </span>
    );
  }
  if (mode.status === 'impractical') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-crimson-text whitespace-nowrap">
        <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        Impractical
      </span>
    );
  }
  if (mode.status === 'tradeoff') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-text whitespace-nowrap">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        Trade-off
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-ink-secondary whitespace-nowrap">
      <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      Practical
    </span>
  );
}

export function ComparisonPanel({
  routes,
  selectedRouteId,
  onSelectRoute,
  onDeleteCustomRoute,
  departureWindow,
  onChangeDeparture,
  scope,
  onChangeScope,
  constraints,
  onChangeConstraints,
  comparison,
  selectedMode,
  onSelectMode,
  onNavigateFactors,
}: ComparisonPanelProps) {
  const maxEmissions = Math.max(
    ...comparison.modes.map((m) => m.emissionsDisplayG),
    1
  );
  const maxTime = Math.max(...comparison.modes.map((m) => m.totalMin), 1);
  const activeModeEval =
    comparison.modes.find((m) => m.mode === selectedMode) ?? comparison.modes[0];
  const scopeLabel = getScopeLabel(scope);
  const impracticalCount = comparison.modes.filter((m) => m.status === 'impractical').length;

  return (
    <div className="space-y-4">
      {/* Page Intro + Route Selector */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="max-w-2xl">
            <h1 className="text-2xl font-bold tracking-[-0.015em] text-ink [text-wrap:balance]">
              Compare campus commuting modes side by side
            </h1>
            <p className="text-sm text-ink-secondary mt-1">
              Weigh travel time, out-of-pocket cost, accessibility, and CO₂e per person across walking,
              bus, shared rides, and private driving.
            </p>
          </div>

          <div
            role="group"
            aria-label="Trip scope"
            className="inline-flex items-center p-1 bg-surface-subtle border border-hairline rounded-lg self-start lg:self-center shrink-0"
          >
            {SCOPE_OPTIONS.map((opt) => {
              const active = scope === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeScope(opt.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-surface text-ink font-semibold border border-hairline'
                      : 'text-ink-secondary hover:text-ink border border-transparent'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Route Selector Tabs */}
        <div
          role="tablist"
          aria-label="Sample campus routes"
          className="grid grid-cols-1 sm:flex sm:flex-wrap items-stretch gap-2 border-b border-hairline pb-3"
        >
          {routes.map((r) => {
            const isActive = r.id === selectedRouteId;
            return (
              <div key={r.id} className="flex items-stretch min-w-0">
                <button
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => onSelectRoute(r.id)}
                  className={`flex-1 sm:flex-initial text-left px-3.5 py-2 transition-colors cursor-pointer border min-w-0 ${
                    r.isCustom ? 'rounded-l-lg border-r-0' : 'rounded-lg'
                  } ${
                    isActive
                      ? 'bg-transit text-white border-transit'
                      : 'bg-surface text-ink border-hairline hover:border-hairline-strong'
                  }`}
                >
                  <div className="text-sm font-semibold whitespace-nowrap truncate max-w-[230px]">
                    {r.shortLabel}
                  </div>
                  <div
                    className={`text-xs mt-0.5 tabular-nums whitespace-nowrap ${
                      isActive ? 'text-white/85' : 'text-ink-muted'
                    }`}
                  >
                    {r.distanceKm.toFixed(1)} km · {r.isCustom ? 'Custom' : r.corridorSummary.split(' ')[0]}
                  </div>
                </button>
                {r.isCustom && (
                  <button
                    type="button"
                    aria-label={`Delete custom route ${r.origin} to ${r.destination}`}
                    onClick={() => onDeleteCustomRoute(r.id)}
                    className={`px-2.5 rounded-r-lg border border-l transition-colors cursor-pointer flex items-center ${
                      isActive
                        ? 'bg-transit text-white/90 hover:bg-transit-hover border-transit border-l-white/25'
                        : 'bg-surface text-ink-muted hover:text-crimson-text border-hairline border-l-hairline'
                    }`}
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Full-width 4-metric KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-hairline border border-hairline rounded-xl overflow-hidden">
        <div className="bg-surface px-4 py-3">
          <p className="text-xs font-medium text-ink-muted">Lowest-emission practical</p>
          <p className="text-base font-bold text-ink mt-0.5 leading-snug">
            {comparison.recommendedMode ? comparison.recommendedMode.serviceName : 'No mode fits'}
          </p>
          <p className="text-xs text-transit mt-0.5 font-medium tabular-nums">
            {comparison.recommendedMode
              ? `${comparison.recommendedMode.totalMin} min · ${formatCurrency(
                  comparison.recommendedMode.costDisplay
                )}`
              : 'Adjust filters below'}
          </p>
        </div>

        <div className="bg-surface px-4 py-3">
          <p className="text-xs font-medium text-ink-muted">CO₂e avoided vs private</p>
          <p className="text-base font-bold font-mono tabular-nums text-ink mt-0.5 leading-snug">
            {comparison.recommendedMode
              ? formatEmissions(Math.max(0, comparison.savingsVsPrivateG))
              : '—'}
          </p>
          <p className="text-xs text-ink-secondary mt-0.5 tabular-nums">
            {comparison.recommendedMode
              ? `${Math.max(0, Math.round(comparison.savingsVsPrivatePct))}% lower (${scopeLabel})`
              : 'No practical baseline'}
          </p>
        </div>

        <div className="bg-surface px-4 py-3">
          <p className="text-xs font-medium text-ink-muted">Cost difference vs private</p>
          <p className="text-base font-bold font-mono tabular-nums text-ink mt-0.5 leading-snug">
            {comparison.recommendedMode
              ? comparison.savingsCostVsPrivate >= 0
                ? formatCurrency(comparison.savingsCostVsPrivate)
                : `+${formatCurrency(Math.abs(comparison.savingsCostVsPrivate))}`
              : '—'}
          </p>
          <p className="text-xs text-ink-secondary mt-0.5">
            {comparison.recommendedMode
              ? comparison.savingsCostVsPrivate >= 0
                ? `Saved ${scopeLabel}`
                : `Extra ${scopeLabel}`
              : 'No practical baseline'}
          </p>
        </div>

        <div className="bg-surface px-4 py-3">
          <p className="text-xs font-medium text-ink-muted">Impractical options</p>
          <p className="text-base font-bold font-mono tabular-nums text-ink mt-0.5 leading-snug">
            {impracticalCount} of 4
          </p>
          <p
            className={`text-xs mt-0.5 font-medium ${
              comparison.lowerEmissionBlocked ? 'text-crimson-text' : 'text-ink-secondary'
            }`}
          >
            {comparison.lowerEmissionBlocked
              ? `${MODE_META[comparison.lowestEmissionOverall.mode].shortName} blocked by limits`
              : 'Lowest-CO₂e option is feasible'}
          </p>
        </div>
      </div>

      {/* Constraints & Schedule Toolbar */}
      <div className="bg-surface border border-hairline rounded-xl px-4 py-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
            <SlidersHorizontal className="w-3.5 h-3.5 text-ink-muted" aria-hidden="true" />
            <span>Schedule</span>
          </div>

          <div role="group" aria-label="Departure time window" className="inline-flex rounded-lg border border-hairline bg-canvas p-0.5">
            {DEPARTURE_OPTIONS.map((opt) => {
              const active = departureWindow === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeDeparture(opt.id)}
                  className={`px-2.5 py-1 text-xs rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-surface text-ink font-semibold border border-hairline'
                      : 'text-ink-secondary hover:text-ink border border-transparent'
                  }`}
                >
                  {opt.label} <span className="font-mono text-[11px] opacity-75">{opt.time}</span>
                </button>
              );
            })}
          </div>

          <label className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={constraints.stepFreeRequired}
              onChange={(e) =>
                onChangeConstraints({ ...constraints, stepFreeRequired: e.target.checked })
              }
              className="w-3.5 h-3.5 accent-transit rounded cursor-pointer"
            />
            Step-free
          </label>

          <label className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={constraints.avoidTransfers}
              onChange={(e) =>
                onChangeConstraints({ ...constraints, avoidTransfers: e.target.checked })
              }
              className="w-3.5 h-3.5 accent-transit rounded cursor-pointer"
            />
            No transfers
          </label>

          <label className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={constraints.weatherSensitive}
              onChange={(e) =>
                onChangeConstraints({ ...constraints, weatherSensitive: e.target.checked })
              }
              className="w-3.5 h-3.5 accent-transit rounded cursor-pointer"
            />
            Rain
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2.5 xl:pt-0 border-t xl:border-t-0 border-hairline shrink-0">
          <label className="flex items-center gap-1.5 text-xs text-ink-secondary whitespace-nowrap">
            <span className="font-medium">Walk</span>
            <select
              value={constraints.maxWalkM}
              onChange={(e) =>
                onChangeConstraints({ ...constraints, maxWalkM: Number(e.target.value) })
              }
              className="bg-canvas border border-hairline rounded-md px-2 py-1 text-xs text-ink font-medium cursor-pointer"
            >
              {WALK_CAP_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-2 text-xs text-ink-secondary whitespace-nowrap">
            <span className="font-medium">Max time</span>
            <input
              type="range"
              min={15}
              max={90}
              step={5}
              value={constraints.maxTravelMin}
              onChange={(e) =>
                onChangeConstraints({ ...constraints, maxTravelMin: Number(e.target.value) })
              }
              className="w-20 accent-transit cursor-pointer"
              aria-label="Maximum travel time in minutes"
            />
            <span className="font-mono font-semibold text-ink w-11 text-right tabular-nums">
              {constraints.maxTravelMin}m
            </span>
          </label>
        </div>
      </div>

      {/* Explicit Impracticality Explanation Alert when lower-emission option is blocked */}
      {comparison.blockedExplanation && (
        <div
          role="status"
          className="bg-amber-soft/55 border border-amber-text/25 rounded-xl px-4 py-2.5 flex items-start gap-2.5 text-xs sm:text-sm text-amber-text"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="leading-snug">
            <strong className="font-semibold">Lower-emission trade-off: </strong>
            {comparison.blockedExplanation}
          </p>
        </div>
      )}

      {/* Main 2-column Workspace: Table + Diagram on left, Live Estimate Breakdown on right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-6">
          {/* Comparison Table */}
          <div className="bg-surface border border-hairline rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-hairline flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-ink">
                  {comparison.route.origin} to {comparison.route.destination}
                </h2>
                <p className="text-xs text-ink-muted mt-0.5">{comparison.route.terrainNote}</p>
              </div>
              <span className="text-xs text-ink-muted font-mono tabular-nums">
                Showing {scopeLabel} values
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse min-w-[600px]">
                <thead>
                  <tr className="border-b border-hairline bg-canvas/70 text-left text-xs font-semibold text-ink-muted">
                    <th className="py-2.5 pl-5 pr-3">Mode</th>
                    <th className="py-2.5 px-3">Travel time</th>
                    <th className="py-2.5 px-3 text-right">Est. cost</th>
                    <th className="py-2.5 px-3">CO₂e / person</th>
                    <th className="py-2.5 pl-3 pr-5">Practicality</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {comparison.modes.map((m) => {
                    const isSelected = m.mode === activeModeEval.mode;
                    const emWidthPct = Math.max(
                      m.emissionsDisplayG > 0 ? 4 : 0,
                      (m.emissionsDisplayG / maxEmissions) * 100
                    );
                    const timeWidthPct = Math.min(100, (m.totalMin / maxTime) * 100);
                    return (
                      <tr
                        key={m.mode}
                        onClick={() => onSelectMode(m.mode)}
                        className={`transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-transit-soft/45'
                            : 'hover:bg-canvas/70'
                        }`}
                      >
                        <td className="py-3.5 pl-5 pr-3 align-top">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectMode(m.mode);
                            }}
                            aria-pressed={isSelected}
                            className="text-left flex items-start gap-2.5 w-full cursor-pointer"
                          >
                            <ModeIcon
                              mode={m.mode}
                              className={`w-4 h-4 mt-0.5 shrink-0 ${
                                m.status === 'impractical' ? 'text-ink-muted' : 'text-ink'
                              }`}
                            />
                            <div>
                              <div className="font-semibold text-ink leading-tight">
                                {MODE_META[m.mode].name}
                              </div>
                              <div className="text-xs text-ink-muted mt-0.5">
                                {m.serviceName}
                              </div>
                            </div>
                          </button>
                        </td>

                        <td className="py-3.5 px-3 align-top">
                          <div className="font-mono font-semibold text-ink tabular-nums">
                            {m.totalMin} min
                          </div>
                          <div className="w-28 h-1.5 bg-surface-subtle rounded-full overflow-hidden mt-1.5 flex">
                            <div
                              className="h-full bg-[#3D7A67]"
                              style={{
                                width: `${m.totalMin > 0 ? (m.walkMin / m.totalMin) * timeWidthPct : 0}%`,
                              }}
                            />
                            <div
                              className="h-full bg-[#D97706]"
                              style={{
                                width: `${m.totalMin > 0 ? (m.waitMin / m.totalMin) * timeWidthPct : 0}%`,
                              }}
                            />
                            <div
                              className="h-full"
                              style={{
                                width: `${m.totalMin > 0 ? (m.rideMin / m.totalMin) * timeWidthPct : 0}%`,
                                backgroundColor: MODE_META[m.mode].colorHex,
                              }}
                            />
                          </div>
                          <div className="text-[11px] text-ink-muted mt-1 font-mono tabular-nums">
                            {m.walkMin}w{m.waitMin > 0 ? ` · ${m.waitMin}wt` : ''}
                            {m.rideMin > 0 ? ` · ${m.rideMin}r` : ''}
                          </div>
                        </td>

                        <td className="py-3.5 px-3 align-top text-right">
                          <div className="font-mono font-semibold text-ink tabular-nums">
                            {formatCurrency(m.costDisplay)}
                          </div>
                          <div className="text-[11px] text-ink-muted mt-1 font-mono tabular-nums">
                            {formatCurrency(m.costPerTrip)}/trip
                          </div>
                        </td>

                        <td className="py-3.5 px-3 align-top">
                          <div className="font-mono font-semibold text-ink tabular-nums">
                            {formatEmissions(m.emissionsDisplayG)}
                          </div>
                          <div className="w-28 h-1.5 bg-surface-subtle rounded-full overflow-hidden mt-1.5">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${emWidthPct}%`,
                                backgroundColor: MODE_META[m.mode].colorHex,
                              }}
                            />
                          </div>
                          <div className="text-[11px] text-ink-muted mt-1 font-mono tabular-nums">
                            {m.emissionsPerKmG.toFixed(0)} g/km
                          </div>
                        </td>

                        <td className="py-3.5 pl-3 pr-5 align-top max-w-[210px]">
                          <StatusLabel mode={m} />
                          <p className="text-[11px] text-ink-muted mt-1 leading-snug">
                            {m.reasons[0]
                              ? m.reasons[0]
                              : m.warnings[0]
                              ? m.warnings[0]
                              : m.stepFree
                              ? 'Step-free · meets limits'
                              : `${m.maxGradePct.toFixed(1)}% max grade`}
                          </p>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="px-5 py-2.5 bg-canvas/60 border-t border-hairline flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted">
              <span>Click any row to inspect route legs, accessibility details, and the emission formula.</span>
              <span className="font-mono">w = walk · wt = wait/transfer · r = ride</span>
            </div>
          </div>

          {/* Schematic SVG diagram for selected mode */}
          <RouteDiagram
            mode={activeModeEval}
            origin={comparison.route.origin}
            destination={comparison.route.destination}
            maxTravelMin={constraints.maxTravelMin}
          />
        </div>

        {/* Right sticky column: Formula & Explainability */}
        <div className="lg:col-span-4 lg:sticky lg:top-20">
          <EstimateBreakdown
            mode={activeModeEval}
            privateBaseline={comparison.privateBaseline}
            scope={scope}
            onEditFactors={onNavigateFactors}
          />
        </div>
      </div>
    </div>
  );
}
