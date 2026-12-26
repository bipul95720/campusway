import { RotateCcw, ArrowRight } from 'lucide-react';
import {
  BUS_PRESETS,
  DEFAULT_EMISSION_FACTORS,
  PRIVATE_PRESETS,
  SHARED_PRESETS,
} from '../data/routes';
import { AccessibilityConstraints, CampusRoute, EmissionFactorConfig } from '../types';
import { compareRoute, formatCurrency, formatEmissions } from '../utils/emissions';

interface FactorsPanelProps {
  factors: EmissionFactorConfig;
  onChangeFactors: (next: EmissionFactorConfig) => void;
  routes: CampusRoute[];
  constraints: AccessibilityConstraints;
  onOpenCompare: () => void;
}

export function FactorsPanel({
  factors,
  onChangeFactors,
  routes,
  constraints,
  onOpenCompare,
}: FactorsPanelProps) {
  const isModified = JSON.stringify(factors) !== JSON.stringify(DEFAULT_EMISSION_FACTORS);

  const previewRows = routes.slice(0, 3).map((route) => {
    const res = compareRoute(route, factors, constraints, 'peak', 'one-way');
    return { route, res };
  });

  const busPerPaxKm = factors.bus.gramsPerVehKm / Math.max(1, factors.bus.occupancy);
  const sharedPerPaxKm =
    (factors.shared.gramsPerVehKm * factors.shared.deadheadMultiplier) /
    Math.max(1, factors.shared.occupancy);
  const privatePerPaxKm = factors.private.gramsPerVehKm / Math.max(1, factors.private.occupancy);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink [text-wrap:balance]">
            Emission factors and occupancy
          </h1>
          <p className="text-sm text-ink-secondary mt-1.5 leading-relaxed">
            Adjust vehicle efficiency, ridership, pickup detour, and trip costs. Every change
            updates route estimates and recommendations immediately and saves locally.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            disabled={!isModified}
            onClick={() => onChangeFactors(DEFAULT_EMISSION_FACTORS)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-hairline bg-surface text-ink hover:bg-canvas disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Reset defaults
          </button>
          <button
            type="button"
            onClick={onOpenCompare}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-transit text-white hover:bg-transit-hover transition-colors whitespace-nowrap cursor-pointer"
          >
            Back to compare
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* 2x2 Grid of Editable Mode Factors */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Walking */}
        <section className="bg-surface border border-hairline rounded-xl p-5 space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-ink">Walking</h2>
              <p className="text-xs text-ink-muted mt-0.5">Direct transport emissions default to zero.</p>
            </div>
            <span className="font-mono text-sm font-bold text-transit tabular-nums">
              {factors.walking.gramsPerPaxKm.toFixed(0)} g/pax-km
            </span>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-ink-secondary">
              Optional dietary / lifecycle factor (g CO₂e / pax-km)
            </span>
            <input
              type="number"
              min={0}
              max={300}
              step={1}
              value={factors.walking.gramsPerPaxKm}
              onChange={(e) => {
                const v = Number(e.target.value);
                onChangeFactors({
                  ...factors,
                  walking: {
                    ...factors.walking,
                    gramsPerPaxKm: Number.isFinite(v) ? Math.max(0, Math.min(300, v)) : 0,
                  },
                });
              }}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-canvas border border-hairline rounded-lg text-ink"
            />
          </label>
          <p className="text-xs text-ink-muted leading-relaxed">
            Tailpipe accounting sets walking to 0 g/km. Some studies add ~20–60 g/km to reflect
            incremental food energy intake.
          </p>
        </section>

        {/* Bus / Shuttle */}
        <section className="bg-surface border border-hairline rounded-xl p-5 space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-ink">Bus / Shuttle</h2>
              <p className="text-xs text-ink-muted mt-0.5">Vehicle emissions divided across average ridership.</p>
            </div>
            <span className="font-mono text-sm font-bold text-[#1D6FA5] tabular-nums">
              {busPerPaxKm.toFixed(1)} g/pax-km
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Bus fleet presets">
            {(Object.keys(BUS_PRESETS) as Array<keyof typeof BUS_PRESETS>).map((key) => {
              const active = factors.bus.fleetPreset === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() =>
                    onChangeFactors({
                      ...factors,
                      bus: {
                        ...factors.bus,
                        fleetPreset: key,
                        gramsPerVehKm: BUS_PRESETS[key].gramsPerVehKm,
                        label: BUS_PRESETS[key].label,
                      },
                    })
                  }
                  className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-transit text-white border-transit'
                      : 'bg-canvas text-ink-secondary border-hairline hover:text-ink'
                  }`}
                >
                  {BUS_PRESETS[key].label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-ink-secondary">g CO₂e / vehicle-km</span>
              <input
                type="number"
                min={0}
                max={3000}
                step={10}
                value={factors.bus.gramsPerVehKm}
                onChange={(e) =>
                  onChangeFactors({
                    ...factors,
                    bus: {
                      ...factors.bus,
                      fleetPreset: 'custom',
                      gramsPerVehKm: Math.max(0, Math.min(3000, Number(e.target.value) || 0)),
                    },
                  })
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-canvas border border-hairline rounded-lg text-ink"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-ink-secondary">Default fare ($)</span>
              <input
                type="number"
                min={0}
                max={20}
                step={0.25}
                value={factors.bus.farePerTrip}
                onChange={(e) =>
                  onChangeFactors({
                    ...factors,
                    bus: {
                      ...factors.bus,
                      farePerTrip: Math.max(0, Math.min(20, Number(e.target.value) || 0)),
                    },
                  })
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-canvas border border-hairline rounded-lg text-ink"
              />
            </label>
          </div>

          <label className="block space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="font-medium text-ink-secondary">Average occupancy (riders)</span>
              <span className="font-mono font-semibold text-ink tabular-nums">
                {factors.bus.occupancy} riders
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={60}
              step={1}
              value={factors.bus.occupancy}
              onChange={(e) =>
                onChangeFactors({
                  ...factors,
                  bus: { ...factors.bus, occupancy: Number(e.target.value) },
                })
              }
              className="w-full accent-transit cursor-pointer"
            />
          </label>
        </section>

        {/* Shared Ride / Carpool */}
        <section className="bg-surface border border-hairline rounded-xl p-5 space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-ink">Shared ride / Carpool</h2>
              <p className="text-xs text-ink-muted mt-0.5">Includes pickup detour multiplier divided by riders.</p>
            </div>
            <span className="font-mono text-sm font-bold text-[#0F766E] tabular-nums">
              {sharedPerPaxKm.toFixed(1)} g/pax-km
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Shared ride presets">
            {(Object.keys(SHARED_PRESETS) as Array<keyof typeof SHARED_PRESETS>).map((key) => {
              const active = factors.shared.vehiclePreset === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() =>
                    onChangeFactors({
                      ...factors,
                      shared: {
                        ...factors.shared,
                        vehiclePreset: key,
                        gramsPerVehKm: SHARED_PRESETS[key].gramsPerVehKm,
                        occupancy: SHARED_PRESETS[key].defaultOccupancy,
                        deadheadMultiplier: SHARED_PRESETS[key].deadhead,
                        label: SHARED_PRESETS[key].label,
                      },
                    })
                  }
                  className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-transit text-white border-transit'
                      : 'bg-canvas text-ink-secondary border-hairline hover:text-ink'
                  }`}
                >
                  {SHARED_PRESETS[key].label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-ink-secondary">g CO₂e / vehicle-km</span>
              <input
                type="number"
                min={0}
                max={1200}
                step={5}
                value={factors.shared.gramsPerVehKm}
                onChange={(e) =>
                  onChangeFactors({
                    ...factors,
                    shared: {
                      ...factors.shared,
                      vehiclePreset: 'custom',
                      gramsPerVehKm: Math.max(0, Math.min(1200, Number(e.target.value) || 0)),
                    },
                  })
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-canvas border border-hairline rounded-lg text-ink"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-ink-secondary">Detour / deadhead (×)</span>
              <input
                type="number"
                min={1}
                max={2}
                step={0.02}
                value={factors.shared.deadheadMultiplier}
                onChange={(e) =>
                  onChangeFactors({
                    ...factors,
                    shared: {
                      ...factors.shared,
                      deadheadMultiplier: Math.max(1, Math.min(2, Number(e.target.value) || 1)),
                    },
                  })
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-canvas border border-hairline rounded-lg text-ink"
              />
            </label>
          </div>

          <label className="block space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="font-medium text-ink-secondary">Riders sharing vehicle</span>
              <span className="font-mono font-semibold text-ink tabular-nums">
                {factors.shared.occupancy} riders
              </span>
            </div>
            <input
              type="range"
              min={2}
              max={8}
              step={1}
              value={factors.shared.occupancy}
              onChange={(e) =>
                onChangeFactors({
                  ...factors,
                  shared: { ...factors.shared, occupancy: Number(e.target.value) },
                })
              }
              className="w-full accent-transit cursor-pointer"
            />
          </label>
        </section>

        {/* Private Vehicle */}
        <section className="bg-surface border border-hairline rounded-xl p-5 space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-ink">Private vehicle</h2>
              <p className="text-xs text-ink-muted mt-0.5">Reference car with editable fuel type, occupancy & parking.</p>
            </div>
            <span className="font-mono text-sm font-bold text-ink-secondary tabular-nums">
              {privatePerPaxKm.toFixed(1)} g/pax-km
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Private vehicle fuel presets">
            {(Object.keys(PRIVATE_PRESETS) as Array<keyof typeof PRIVATE_PRESETS>).map((key) => {
              const active = factors.private.fuelPreset === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() =>
                    onChangeFactors({
                      ...factors,
                      private: {
                        ...factors.private,
                        fuelPreset: key,
                        gramsPerVehKm: PRIVATE_PRESETS[key].gramsPerVehKm,
                        label: PRIVATE_PRESETS[key].label,
                      },
                    })
                  }
                  className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-transit text-white border-transit'
                      : 'bg-canvas text-ink-secondary border-hairline hover:text-ink'
                  }`}
                >
                  {PRIVATE_PRESETS[key].label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-3 gap-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-ink-secondary">g / veh-km</span>
              <input
                type="number"
                min={0}
                max={800}
                step={5}
                value={factors.private.gramsPerVehKm}
                onChange={(e) =>
                  onChangeFactors({
                    ...factors,
                    private: {
                      ...factors.private,
                      fuelPreset: 'custom',
                      gramsPerVehKm: Math.max(0, Math.min(800, Number(e.target.value) || 0)),
                    },
                  })
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-canvas border border-hairline rounded-lg text-ink"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-ink-secondary">Fuel $/km</span>
              <input
                type="number"
                min={0}
                max={3}
                step={0.02}
                value={factors.private.fuelCostPerKm}
                onChange={(e) =>
                  onChangeFactors({
                    ...factors,
                    private: {
                      ...factors.private,
                      fuelCostPerKm: Math.max(0, Math.min(3, Number(e.target.value) || 0)),
                    },
                  })
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-canvas border border-hairline rounded-lg text-ink"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-ink-secondary">Parking ($)</span>
              <input
                type="number"
                min={0}
                max={40}
                step={0.5}
                value={factors.private.parkingPerTrip}
                onChange={(e) =>
                  onChangeFactors({
                    ...factors,
                    private: {
                      ...factors.private,
                      parkingPerTrip: Math.max(0, Math.min(40, Number(e.target.value) || 0)),
                    },
                  })
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-canvas border border-hairline rounded-lg text-ink"
              />
            </label>
          </div>

          <label className="block space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="font-medium text-ink-secondary">Vehicle occupancy</span>
              <span className="font-mono font-semibold text-ink tabular-nums">
                {factors.private.occupancy} {factors.private.occupancy === 1 ? 'person (solo)' : 'people'}
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={5}
              step={1}
              value={factors.private.occupancy}
              onChange={(e) =>
                onChangeFactors({
                  ...factors,
                  private: { ...factors.private, occupancy: Number(e.target.value) },
                })
              }
              className="w-full accent-transit cursor-pointer"
            />
          </label>
        </section>
      </div>

      {/* Live Impact Preview Table */}
      <div className="bg-surface border border-hairline rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-hairline">
          <h2 className="text-base font-bold text-ink">Live impact across sample routes (one-way, peak)</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[640px] border-collapse">
            <thead>
              <tr className="bg-canvas/70 border-b border-hairline text-left text-xs font-semibold text-ink-muted">
                <th className="py-2.5 pl-5 pr-3">Route</th>
                <th className="py-2.5 px-3 text-right">Walk</th>
                <th className="py-2.5 px-3 text-right">Bus</th>
                <th className="py-2.5 px-3 text-right">Shared</th>
                <th className="py-2.5 px-3 text-right">Private</th>
                <th className="py-2.5 pl-3 pr-5">Recommended</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline font-mono text-xs tabular-nums">
              {previewRows.map(({ route, res }) => {
                const walk = res.modes.find((m) => m.mode === 'walking')!;
                const bus = res.modes.find((m) => m.mode === 'bus')!;
                const shared = res.modes.find((m) => m.mode === 'shared')!;
                const priv = res.modes.find((m) => m.mode === 'private')!;
                return (
                  <tr key={route.id}>
                    <td className="py-3 pl-5 pr-3 font-sans font-semibold text-ink">
                      {route.origin} → {route.destination}
                    </td>
                    <td className="py-3 px-3 text-right text-ink-secondary">
                      {formatEmissions(walk.emissionsDisplayG)}
                    </td>
                    <td className="py-3 px-3 text-right text-ink-secondary">
                      {formatEmissions(bus.emissionsDisplayG)}
                    </td>
                    <td className="py-3 px-3 text-right text-ink-secondary">
                      {formatEmissions(shared.emissionsDisplayG)}
                    </td>
                    <td className="py-3 px-3 text-right text-ink font-semibold">
                      {formatEmissions(priv.emissionsDisplayG)}
                    </td>
                    <td className="py-3 pl-3 pr-5 font-sans">
                      <span className="font-semibold text-transit">
                        {res.recommendedMode ? res.recommendedMode.serviceName : 'None fits'}
                      </span>
                      {res.recommendedMode && (
                        <span className="text-ink-muted ml-2">
                          ({formatCurrency(res.recommendedMode.costDisplay)})
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
