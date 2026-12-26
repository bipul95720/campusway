import { DEFAULT_EMISSION_FACTORS } from '../data/routes';

interface MethodologyViewProps {
  onOpenFactors: () => void;
}

export function MethodologyView({ onOpenFactors }: MethodologyViewProps) {
  return (
    <div className="max-w-3xl space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink [text-wrap:balance]">
          How estimates and practicality checks work
        </h1>
        <p className="text-sm text-ink-secondary mt-2 leading-relaxed">
          CampusWay uses transparent, editable formulas with illustrative sample schedules so
          students and staff can inspect every assumption instead of trusting a black-box score.
        </p>
      </div>

      <section className="space-y-4 border-t border-hairline pt-6">
        <h2 className="text-lg font-bold text-ink">Emissions formulas</h2>
        <div className="bg-surface border border-hairline rounded-xl divide-y divide-hairline text-sm">
          <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="font-semibold text-ink">Walking</p>
              <p className="text-xs text-ink-muted">Direct tailpipe defaults to zero; optional dietary input editable.</p>
            </div>
            <code className="font-mono text-xs bg-canvas px-2.5 py-1.5 rounded text-ink shrink-0">
              distance_km × factor_g_per_pax_km
            </code>
          </div>
          <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="font-semibold text-ink">Bus / Shuttle</p>
              <p className="text-xs text-ink-muted">Default {DEFAULT_EMISSION_FACTORS.bus.gramsPerVehKm} g/veh-km ÷ {DEFAULT_EMISSION_FACTORS.bus.occupancy} riders.</p>
            </div>
            <code className="font-mono text-xs bg-canvas px-2.5 py-1.5 rounded text-ink shrink-0">
              (distance_km × veh_g_per_km) ÷ riders
            </code>
          </div>
          <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="font-semibold text-ink">Shared ride / Carpool</p>
              <p className="text-xs text-ink-muted">Includes pickup detour multiplier (default {DEFAULT_EMISSION_FACTORS.shared.deadheadMultiplier}×).</p>
            </div>
            <code className="font-mono text-xs bg-canvas px-2.5 py-1.5 rounded text-ink shrink-0">
              (distance_km × detour × veh_g_per_km) ÷ riders
            </code>
          </div>
          <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="font-semibold text-ink">Private vehicle</p>
              <p className="text-xs text-ink-muted">Default petrol compact ({DEFAULT_EMISSION_FACTORS.private.gramsPerVehKm} g/veh-km) solo baseline.</p>
            </div>
            <code className="font-mono text-xs bg-canvas px-2.5 py-1.5 rounded text-ink shrink-0">
              (distance_km × veh_g_per_km) ÷ occupants
            </code>
          </div>
        </div>
      </section>

      <section className="space-y-3 border-t border-hairline pt-6">
        <h2 className="text-lg font-bold text-ink">Door-to-door travel time & cost</h2>
        <p className="text-sm text-ink-secondary leading-relaxed">
          Total time combines <strong>access walk + average wait / transfer gap + in-vehicle ride</strong>{' '}
          for Peak (08:30), Midday (12:30), and Late Evening (21:45). Average transit wait time is
          modeled as half the scheduled headway, plus transfer penalties where a hub connection is
          required. Private vehicle times include peak parking search time.
        </p>
        <p className="text-sm text-ink-secondary leading-relaxed">
          Out-of-pocket costs reflect representative student/staff fares, shared-ride base fee plus
          per-km rate split across riders, and private fuel plus daily parking allocation. Fixed
          vehicle ownership costs (insurance, depreciation, maintenance) are excluded from the
          per-trip baseline.
        </p>
      </section>

      <section className="space-y-3 border-t border-hairline pt-6">
        <h2 className="text-lg font-bold text-ink">Practicality & accessibility rules</h2>
        <ul className="space-y-2 text-sm text-ink-secondary leading-relaxed">
          <li>
            <strong>Step-free requirement:</strong> Flags modes with stairs, steep slopes exceeding
            accessible ramp guidance (~8.3%), or non-elevator footbridges.
          </li>
          <li>
            <strong>Max walking leg:</strong> Measures total combined walking distance (origin to
            stop + transfers + stop to building entrance) against the selected limit.
          </li>
          <li>
            <strong>Avoid transfers:</strong> Marks multi-vehicle routes impractical regardless of
            their lower emissions.
          </li>
          <li>
            <strong>Travel time cap:</strong> Any mode exceeding your door-to-door minute limit is
            marked impractical, allowing the tool to surface the lowest-emission <em>feasible</em>{' '}
            alternative.
          </li>
          <li>
            <strong>Weather sensitivity:</strong> Flags exposed walks over 600 m and warns on long
            outdoor transit waits (≥12 min).
          </li>
        </ul>
      </section>

      <section className="space-y-3 border-t border-hairline pt-6">
        <h2 className="text-lg font-bold text-ink">Data note & limitations</h2>
        <p className="text-sm text-ink-secondary leading-relaxed">
          The three built-in corridors (Oakridge Dorms → Science Quad, Midtown Station →
          Engineering Hall, and Westview Park & Ride → Medical Campus) use realistic sample
          schedules and representative tailpipe/grid emission benchmarks comparable to published
          national transport inventories. They are intended for transparent comparison and scenario
          testing rather than live transit arrival dispatch.
        </p>
        <button
          type="button"
          onClick={onOpenFactors}
          className="text-sm font-semibold text-transit hover:text-transit-hover underline underline-offset-4 cursor-pointer"
        >
          Customize emission factors and occupancy →
        </button>
      </section>
    </div>
  );
}
