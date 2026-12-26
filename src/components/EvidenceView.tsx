import { AlertTriangle, ArrowRight, CheckCircle2 } from 'lucide-react';
import { AccessibilityConstraints, CampusRoute, EmissionFactorConfig } from '../types';
import { compareRoute, formatCurrency, formatEmissions } from '../utils/emissions';

interface EvidenceViewProps {
  routes: CampusRoute[];
  factors: EmissionFactorConfig;
  onInspectRoute: (
    routeId: string,
    options?: { departure?: 'peak' | 'midday' | 'late'; constraints?: Partial<AccessibilityConstraints> }
  ) => void;
}

const STANDARD_CONSTRAINTS: AccessibilityConstraints = {
  stepFreeRequired: false,
  maxWalkM: 20000,
  avoidTransfers: false,
  maxTravelMin: 60,
  weatherSensitive: false,
};

const STRICT_ACCESSIBLE_CONSTRAINTS: AccessibilityConstraints = {
  stepFreeRequired: true,
  maxWalkM: 500,
  avoidTransfers: true,
  maxTravelMin: 45,
  weatherSensitive: false,
};

export function EvidenceView({ routes, factors, onInspectRoute }: EvidenceViewProps) {
  const coreRoutes = routes.slice(0, 3);

  return (
    <div className="space-y-6">
      <div className="max-w-3xl">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink [text-wrap:balance]">
          Three-route evidence summary
        </h1>
        <p className="text-sm text-ink-secondary mt-1.5 leading-relaxed">
          Comparing realistic short, urban commuter, and suburban park-and-ride trips side by
          side using your current emission factors. Each scenario shows both the lowest-emission
          option and the exact point where it becomes impractical.
        </p>
      </div>

      {/* Cards for the 3 realistic routes */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
        {coreRoutes.map((route, idx) => {
          const peak = compareRoute(route, factors, STANDARD_CONSTRAINTS, 'peak', 'one-way');
          const late = compareRoute(route, factors, STANDARD_CONSTRAINTS, 'late', 'one-way');
          const strict = compareRoute(
            route,
            factors,
            STRICT_ACCESSIBLE_CONSTRAINTS,
            'peak',
            'one-way'
          );

          const peakBus = peak.modes.find((m) => m.mode === 'bus')!;
          const lateBus = late.modes.find((m) => m.mode === 'bus')!;

          return (
            <article
              key={route.id}
              className="bg-surface border border-hairline rounded-xl p-5 flex flex-col justify-between gap-5"
            >
              <div className="space-y-4">
                <div>
                  <p className="text-xs font-mono text-ink-muted tabular-nums whitespace-nowrap">
                    Route 0{idx + 1} · {route.distanceKm.toFixed(1)} km
                  </p>
                  <h2 className="text-lg font-bold text-ink mt-1 lg:min-h-[3.25rem] leading-snug">
                    {route.origin} to {route.destination}
                  </h2>
                </div>

                {/* Peak vs Strict vs Late table */}
                <div className="border-t border-hairline divide-y divide-hairline text-xs">
                  <div className="py-2.5 flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-ink">Peak (08:30 · standard)</p>
                      <p className="text-ink-muted mt-0.5 tabular-nums">
                        {peak.recommendedMode
                          ? `${peak.recommendedMode.totalMin} min · ${formatCurrency(
                              peak.recommendedMode.costDisplay
                            )}`
                          : 'No option fits'}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="inline-flex items-center gap-1 font-semibold text-transit">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        {peak.recommendedMode?.serviceName ?? 'Blocked'}
                      </span>
                      <p className="font-mono text-ink-muted tabular-nums mt-0.5">
                        {peak.recommendedMode
                          ? formatEmissions(peak.recommendedMode.emissionsDisplayG)
                          : '—'}
                      </p>
                    </div>
                  </div>

                  <div className="py-2.5 flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-ink">Late evening (21:45)</p>
                      <p className="text-ink-muted mt-0.5 tabular-nums">
                        Bus {peakBus.totalMin}m → {lateBus.totalMin}m
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="font-semibold text-ink-secondary">
                        {late.recommendedMode?.serviceName ?? 'Blocked'}
                      </span>
                      <p className="font-mono text-ink-muted tabular-nums mt-0.5">
                        {late.recommendedMode
                          ? formatEmissions(late.recommendedMode.emissionsDisplayG)
                          : '—'}
                      </p>
                    </div>
                  </div>

                  <div className="py-2.5 flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-ink">Step-free · ≤45 min · no transfer</p>
                      <p className="text-ink-muted mt-0.5">
                        {strict.lowerEmissionBlocked
                          ? 'Lowest-CO₂e blocked'
                          : 'Accessible & direct'}
                      </p>
                    </div>
                    <div className="text-right">
                      <span
                        className={`font-semibold ${
                          strict.lowerEmissionBlocked ? 'text-amber-text' : 'text-transit'
                        }`}
                      >
                        {strict.recommendedMode?.serviceName ?? 'None fits'}
                      </span>
                      <p className="font-mono text-ink-muted tabular-nums mt-0.5">
                        {strict.recommendedMode
                          ? formatEmissions(strict.recommendedMode.emissionsDisplayG)
                          : '—'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Key finding */}
                <p className="text-xs text-ink-secondary leading-relaxed">
                  {route.evidenceTakeaway}
                </p>

                {/* Explicit impractical condition */}
                <div className="bg-amber-soft/50 border border-amber-text/20 rounded-lg p-3 text-xs text-amber-text leading-relaxed flex items-start gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    <strong className="font-semibold">When impractical: </strong>
                    {route.impracticalTriggerSummary}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    onInspectRoute(route.id, {
                      departure: 'peak',
                      constraints: STRICT_ACCESSIBLE_CONSTRAINTS,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-transit text-white hover:bg-transit-hover transition-colors cursor-pointer whitespace-nowrap"
                >
                  Inspect strict access
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onInspectRoute(route.id, {
                      departure: 'late',
                      constraints: STANDARD_CONSTRAINTS,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-hairline bg-canvas text-ink hover:bg-surface-subtle transition-colors cursor-pointer whitespace-nowrap"
                >
                  Check late evening
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Cross-Route Numeric Matrix */}
      <div className="bg-surface border border-hairline rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-hairline">
          <h2 className="text-base font-bold text-ink">
            Mode-by-mode comparison (peak 08:30 · one-way)
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse min-w-[700px]">
            <thead>
              <tr className="bg-canvas/70 border-b border-hairline text-left font-semibold text-ink-muted">
                <th className="py-2.5 pl-5 pr-3">Route</th>
                <th className="py-2.5 px-3">Mode</th>
                <th className="py-2.5 px-3 text-right">Time</th>
                <th className="py-2.5 px-3 text-right">Cost</th>
                <th className="py-2.5 px-3 text-right">CO₂e / pax</th>
                <th className="py-2.5 px-3">Step-free</th>
                <th className="py-2.5 pl-3 pr-5">Primary practical limit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {coreRoutes.flatMap((route) => {
                const peak = compareRoute(route, factors, STANDARD_CONSTRAINTS, 'peak', 'one-way');
                return peak.modes.map((m, mIdx) => (
                  <tr key={`${route.id}-${m.mode}`} className={mIdx === 0 ? 'border-t border-hairline-strong/60' : ''}>
                    <td className="py-2.5 pl-5 pr-3 font-semibold text-ink">
                      {mIdx === 0 ? route.shortLabel : ''}
                    </td>
                    <td className="py-2.5 px-3 text-ink-secondary">{m.serviceName}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-ink">
                      {m.totalMin} min
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-ink">
                      {formatCurrency(m.costDisplay)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-ink font-semibold">
                      {formatEmissions(m.emissionsDisplayG)}
                    </td>
                    <td className={`py-2.5 px-3 font-medium ${m.stepFree ? 'text-transit' : 'text-crimson-text'}`}>
                      {m.stepFree ? 'Yes' : 'No'}
                    </td>
                    <td className="py-2.5 pl-3 pr-5 text-ink-muted">
                      {m.mode === 'private' && factors.private.fuelPreset !== 'petrol'
                        ? `Using ${factors.private.label} (${factors.private.gramsPerVehKm} g/veh-km ÷ ${factors.private.occupancy}); parking cost still applies.`
                        : m.impracticalScenarioHint}
                    </td>
                  </tr>
                ));
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
