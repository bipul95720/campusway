import {
  AccessibilityConstraints,
  CampusRoute,
  DepartureWindow,
  EmissionFactorConfig,
  ModeEvaluation,
  PracticalityStatus,
  RouteComparisonResult,
  TransportMode,
  TripScope,
} from '../types';

const MODE_ORDER: TransportMode[] = ['walking', 'bus', 'shared', 'private'];

export function getScopeMultiplier(scope: TripScope): number {
  switch (scope) {
    case 'one-way':
      return 1;
    case 'round-trip':
      return 2;
    case 'weekly':
      return 10; // 5 days × round trip
  }
}

export function getScopeLabel(scope: TripScope): string {
  switch (scope) {
    case 'one-way':
      return 'one-way';
    case 'round-trip':
      return 'round trip';
    case 'weekly':
      return 'weekly (5 days)';
  }
}

export function formatEmissions(grams: number): string {
  if (grams === 0) return '0 g';
  if (Math.abs(grams) >= 1000) {
    return `${(grams / 1000).toFixed(2)} kg`;
  }
  return `${Math.round(grams)} g`;
}

export function formatCurrency(amount: number): string {
  if (amount <= 0) return '$0.00';
  return `$${amount.toFixed(2)}`;
}

export function sanitizePositive(value: number, fallback: number, min = 0, max = 10000): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

export function calculateModeEmissionsPerTrip(
  mode: TransportMode,
  distanceKm: number,
  factors: EmissionFactorConfig
): { grams: number; formulaExpression: string; formulaSteps: string[]; caveatNote: string } {
  const safeDistance = Math.max(0, distanceKm);

  if (mode === 'walking') {
    const rate = sanitizePositive(factors.walking.gramsPerPaxKm, 0, 0, 500);
    const grams = safeDistance * rate;
    return {
      grams,
      formulaExpression: `${safeDistance.toFixed(1)} km × ${rate.toFixed(0)} g/pax-km = ${grams.toFixed(0)} g`,
      formulaSteps: [
        `Route walking distance: ${safeDistance.toFixed(1)} km`,
        `Emission factor (walking): ${rate.toFixed(0)} g CO₂e/passenger-km`,
        rate === 0
          ? 'No fuel combustion or grid electricity draw.'
          : 'Includes user-edited lifecycle dietary factor.',
      ],
      caveatNote:
        rate === 0
          ? 'Tailpipe emissions are zero. You can adjust the dietary/lifecycle factor in Factors if desired.'
          : 'Using a custom dietary factor for walking; direct transport emissions remain zero.',
    };
  }

  if (mode === 'bus') {
    const vehRate = sanitizePositive(factors.bus.gramsPerVehKm, 822, 0, 5000);
    const occ = sanitizePositive(factors.bus.occupancy, 22, 1, 150);
    const perPaxKm = vehRate / occ;
    const grams = safeDistance * perPaxKm;
    return {
      grams,
      formulaExpression: `(${safeDistance.toFixed(1)} km × ${vehRate.toFixed(0)} g/veh-km) ÷ ${occ.toFixed(0)} riders = ${grams.toFixed(0)} g`,
      formulaSteps: [
        `Bus vehicle emission rate: ${vehRate.toFixed(0)} g CO₂e/veh-km (${factors.bus.fleetPreset})`,
        `Average occupancy: ${occ.toFixed(0)} riders → ${perPaxKm.toFixed(1)} g CO₂e/pax-km`,
        `Route transit distance: ${safeDistance.toFixed(1)} km (includes stops/loops)`,
      ],
      caveatNote:
        occ < 10
          ? 'Low occupancy makes per-rider bus emissions approach or exceed a full carpool.'
          : 'Emissions depend heavily on ridership. Late-evening low-occupancy buses emit more per person.',
    };
  }

  if (mode === 'shared') {
    const vehRate = sanitizePositive(factors.shared.gramsPerVehKm, 171, 0, 2000);
    const occ = sanitizePositive(factors.shared.occupancy, 3, 2, 12);
    const deadhead = sanitizePositive(factors.shared.deadheadMultiplier, 1.12, 1, 2.5);
    const effectiveKm = safeDistance * deadhead;
    const grams = (effectiveKm * vehRate) / occ;
    return {
      grams,
      formulaExpression: `(${safeDistance.toFixed(1)} km × ${deadhead.toFixed(2)} detour × ${vehRate.toFixed(0)} g/veh-km) ÷ ${occ.toFixed(0)} riders = ${grams.toFixed(0)} g`,
      formulaSteps: [
        `Direct distance: ${safeDistance.toFixed(1)} km × ${deadhead.toFixed(2)} pickup/detour factor = ${effectiveKm.toFixed(2)} veh-km`,
        `Vehicle emission rate: ${vehRate.toFixed(0)} g CO₂e/veh-km (${factors.shared.vehiclePreset})`,
        `Divided across ${occ.toFixed(0)} riders = ${(grams / Math.max(safeDistance, 0.01)).toFixed(1)} g CO₂e/pax-km`,
      ],
      caveatNote:
        deadhead >= 1.25
          ? 'High rideshare deadhead (empty pickup driving) erodes much of the sharing benefit.'
          : 'Assumes riders are traveling in the same direction; app-hailed detours add 12–25% empty mileage.',
    };
  }

  // private
  const vehRate = sanitizePositive(factors.private.gramsPerVehKm, 171, 0, 2000);
  const occ = sanitizePositive(factors.private.occupancy, 1, 1, 8);
  const grams = (safeDistance * vehRate) / occ;
  return {
    grams,
    formulaExpression: `(${safeDistance.toFixed(1)} km × ${vehRate.toFixed(0)} g/veh-km) ÷ ${occ.toFixed(0)} occupant${occ > 1 ? 's' : ''} = ${grams.toFixed(0)} g`,
    formulaSteps: [
      `Vehicle emission rate: ${vehRate.toFixed(0)} g CO₂e/veh-km (${factors.private.fuelPreset})`,
      `Route driving distance: ${safeDistance.toFixed(1)} km`,
      `Shared across ${occ.toFixed(0)} occupant${occ > 1 ? 's' : ''} = ${(grams / Math.max(safeDistance, 0.01)).toFixed(1)} g CO₂e/pax-km`,
    ],
    caveatNote:
      occ > 1
        ? `Increasing private vehicle occupancy to ${occ} lowers per-person emissions to match shared travel.`
        : 'Solo driving carries 100% of vehicle emissions and parking cost. Tailpipe values exclude vehicle manufacturing.',
  };
}

export function calculateModeCostPerTrip(
  mode: TransportMode,
  distanceKm: number,
  costOverride: number | undefined,
  factors: EmissionFactorConfig
): number {
  if (mode === 'walking') {
    return costOverride ?? 0;
  }
  if (mode === 'bus') {
    if (costOverride !== undefined) return costOverride;
    return sanitizePositive(factors.bus.farePerTrip, 1.5, 0, 50);
  }
  if (mode === 'shared') {
    const occ = sanitizePositive(factors.shared.occupancy, 3, 2, 12);
    const deadhead = sanitizePositive(factors.shared.deadheadMultiplier, 1.12, 1, 2.5);
    const baseFee = sanitizePositive(factors.shared.baseFee, 1.25, 0, 50);
    const costPerKm = sanitizePositive(factors.shared.costPerKm, 0.28, 0, 10);
    const vehicleCost = baseFee + distanceKm * deadhead * costPerKm + factors.private.parkingPerTrip;
    return vehicleCost / occ;
  }
  // private
  const occ = sanitizePositive(factors.private.occupancy, 1, 1, 8);
  const fuelPerKm = sanitizePositive(factors.private.fuelCostPerKm, 0.24, 0, 10);
  const parking = sanitizePositive(factors.private.parkingPerTrip, 3.0, 0, 100);
  return (distanceKm * fuelPerKm + parking) / occ;
}

export function evaluateModePracticality(params: {
  mode: TransportMode;
  totalMin: number;
  walkDistanceM: number;
  transfers: number;
  stepFree: boolean;
  maxGradePct: number;
  waitMin: number;
  headwayMin?: number;
  accessibilityIssue?: string;
  constraints: AccessibilityConstraints;
  departureWindow: DepartureWindow;
}): { status: Exclude<PracticalityStatus, 'recommended'>; reasons: string[]; warnings: string[] } {
  const {
    mode,
    totalMin,
    walkDistanceM,
    transfers,
    stepFree,
    maxGradePct,
    waitMin,
    headwayMin,
    accessibilityIssue,
    constraints,
    departureWindow,
  } = params;

  const reasons: string[] = [];
  const warnings: string[] = [];

  if (constraints.stepFreeRequired && !stepFree) {
    reasons.push(
      accessibilityIssue ?? `Not step-free (max grade ${maxGradePct.toFixed(1)}% exceeds accessible limit)`
    );
  }

  if (constraints.avoidTransfers && transfers > 0) {
    reasons.push(`Requires ${transfers} transfer${transfers > 1 ? 's' : ''} (transfers turned off)`);
  }

  if (walkDistanceM > constraints.maxWalkM) {
    reasons.push(`Walking leg (${walkDistanceM} m) exceeds ${constraints.maxWalkM} m cap`);
  }

  if (totalMin > constraints.maxTravelMin) {
    reasons.push(`Total time (${totalMin} min) exceeds ${constraints.maxTravelMin} min limit`);
  }

  // Structural/practical warnings even when within hard filters
  if (mode === 'walking' && totalMin >= 60 && totalMin <= constraints.maxTravelMin) {
    warnings.push(`Long walk (${totalMin} min) — fatiguing with heavy bags or daily return trips`);
  }
  if (mode === 'walking' && constraints.weatherSensitive && walkDistanceM > 600) {
    reasons.push(`Exposed walk (${walkDistanceM} m) flagged impractical in rain/extreme weather`);
  }
  if (mode === 'bus' && constraints.weatherSensitive && waitMin >= 12) {
    warnings.push(`Long outdoor stop wait (${waitMin} min) in poor weather`);
  }
  if (headwayMin && headwayMin >= 40) {
    warnings.push(`Low frequency (every ${headwayMin} min) — missed bus adds long delay`);
  }
  if (departureWindow === 'late' && mode === 'walking' && walkDistanceM >= 4000) {
    warnings.push('Late-evening long walk relies on main-road detours for lighting');
  }
  if (!constraints.stepFreeRequired && !stepFree) {
    warnings.push(accessibilityIssue ?? `Steep ${maxGradePct.toFixed(1)}% grade affects mobility aids`);
  }
  if (!constraints.avoidTransfers && transfers > 0) {
    warnings.push(`Includes ${transfers} outdoor transfer`);
  }

  if (reasons.length > 0) {
    return { status: 'impractical', reasons, warnings };
  }
  if (warnings.length > 0) {
    return { status: 'tradeoff', reasons: [], warnings };
  }
  return { status: 'practical', reasons: [], warnings: [] };
}

export function compareRoute(
  route: CampusRoute,
  factors: EmissionFactorConfig,
  constraints: AccessibilityConstraints,
  departureWindow: DepartureWindow,
  scope: TripScope
): RouteComparisonResult {
  const multiplier = getScopeMultiplier(scope);

  // Calculate private baseline first for deltas
  const privateProfile = route.modes.private;
  const privateEm = calculateModeEmissionsPerTrip('private', privateProfile.distanceKm, factors);
  const privateCost = calculateModeCostPerTrip(
    'private',
    privateProfile.distanceKm,
    privateProfile.costOverride,
    factors
  );

  const rawModes: ModeEvaluation[] = MODE_ORDER.map((mode) => {
    const profile = route.modes[mode];
    const sched = profile.schedules[departureWindow];
    const totalMin = sched.walkMin + sched.waitMin + sched.rideMin;
    const em = calculateModeEmissionsPerTrip(mode, profile.distanceKm, factors);
    const costPerTrip = calculateModeCostPerTrip(mode, profile.distanceKm, profile.costOverride, factors);

    const practicality = evaluateModePracticality({
      mode,
      totalMin,
      walkDistanceM: profile.walkDistanceM,
      transfers: profile.transfers,
      stepFree: profile.stepFree,
      maxGradePct: profile.maxGradePct,
      waitMin: sched.waitMin,
      headwayMin: sched.headwayMin,
      accessibilityIssue: profile.accessibilityIssue,
      constraints,
      departureWindow,
    });

    const deltaVsPrivateG = (em.grams - privateEm.grams) * multiplier;
    const deltaVsPrivatePct =
      privateEm.grams > 0 ? ((em.grams - privateEm.grams) / privateEm.grams) * 100 : 0;

    return {
      mode,
      serviceName: profile.serviceName,
      status: practicality.status,
      reasons: practicality.reasons,
      warnings: practicality.warnings,
      walkMin: sched.walkMin,
      waitMin: sched.waitMin,
      rideMin: sched.rideMin,
      totalMin,
      headwayMin: sched.headwayMin,
      departureExample: sched.departureExample,
      distanceKm: profile.distanceKm,
      walkDistanceM: profile.walkDistanceM,
      transfers: profile.transfers,
      stepFree: profile.stepFree,
      maxGradePct: profile.maxGradePct,
      accessibilitySummary: profile.accessibilitySummary,
      costPerTrip,
      costDisplay: costPerTrip * multiplier,
      emissionsPerTripG: em.grams,
      emissionsDisplayG: em.grams * multiplier,
      emissionsPerKmG: profile.distanceKm > 0 ? em.grams / profile.distanceKm : 0,
      deltaVsPrivateG,
      deltaVsPrivatePct,
      deltaCostVsPrivate: (costPerTrip - privateCost) * multiplier,
      formulaSteps: em.formulaSteps,
      formulaExpression: em.formulaExpression,
      caveatNote: sched.delayNote ? `${sched.delayNote}. ${em.caveatNote}` : em.caveatNote,
      isLowestEmissionPractical: false,
      isLowestEmissionOverall: false,
      schematicStops: profile.schematicStops,
      impracticalScenarioHint: profile.impracticalScenarioHint,
    };
  });

  // Sort copy to find lowest emissions overall
  const byEmissions = [...rawModes].sort(
    (a, b) => a.emissionsPerTripG - b.emissionsPerTripG || a.totalMin - b.totalMin
  );
  const lowestOverallMode = byEmissions[0].mode;

  // Find lowest-emission practical (or tradeoff) option
  const feasible = rawModes
    .filter((m) => m.status !== 'impractical')
    .sort((a, b) => a.emissionsPerTripG - b.emissionsPerTripG || a.totalMin - b.totalMin);

  const recommended = feasible.length > 0 ? feasible[0] : null;

  const finalModes = rawModes.map((m) => {
    const isLowestOverall = m.mode === lowestOverallMode;
    const isLowestPractical = recommended !== null && m.mode === recommended.mode;
    return {
      ...m,
      status: isLowestPractical ? ('recommended' as PracticalityStatus) : m.status,
      isLowestEmissionOverall: isLowestOverall,
      isLowestEmissionPractical: isLowestPractical,
    };
  });

  const recommendedFinal = recommended
    ? finalModes.find((m) => m.mode === recommended.mode) ?? null
    : null;
  const lowestOverallFinal = finalModes.find((m) => m.mode === lowestOverallMode)!;
  const privateBaseline = finalModes.find((m) => m.mode === 'private')!;

  const lowerEmissionBlocked =
    recommendedFinal !== null && lowestOverallFinal.mode !== recommendedFinal.mode;

  let blockedExplanation: string | null = null;
  if (lowerEmissionBlocked && recommendedFinal) {
    const reasonText =
      lowestOverallFinal.reasons[0] ||
      `does not meet selected time or accessibility constraints`;
    blockedExplanation = `${lowestOverallFinal.serviceName} has lower emissions (${formatEmissions(
      lowestOverallFinal.emissionsDisplayG
    )}), but is impractical here: ${reasonText}. ${recommendedFinal.serviceName} is the lowest-emission practical choice.`;
  } else if (!recommendedFinal) {
    blockedExplanation =
      'No mode meets all active constraints on this route. Relax the travel time cap, walking limit, or transfer preference to compare alternatives.';
  }

  const savingsVsPrivateG = recommendedFinal
    ? privateBaseline.emissionsDisplayG - recommendedFinal.emissionsDisplayG
    : 0;
  const savingsVsPrivatePct =
    recommendedFinal && privateBaseline.emissionsDisplayG > 0
      ? (savingsVsPrivateG / privateBaseline.emissionsDisplayG) * 100
      : 0;
  const savingsCostVsPrivate = recommendedFinal
    ? privateBaseline.costDisplay - recommendedFinal.costDisplay
    : 0;

  return {
    route,
    departureWindow,
    scope,
    multiplier,
    modes: finalModes,
    recommendedMode: recommendedFinal,
    lowestEmissionOverall: lowestOverallFinal,
    privateBaseline,
    savingsVsPrivateG,
    savingsVsPrivatePct,
    savingsCostVsPrivate,
    lowerEmissionBlocked,
    blockedExplanation,
  };
}

export interface CustomRouteInput {
  origin: string;
  destination: string;
  distanceKm: number;
  busTimeMin: number;
  busTransfers: number;
  stepFreeBus: boolean;
  busWalkM: number;
  maxGradePct: number;
}

export function validateCustomRouteInput(input: CustomRouteInput): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!input.origin.trim()) errors.origin = 'Enter a starting location.';
  if (!input.destination.trim()) errors.destination = 'Enter a campus destination.';
  if (!Number.isFinite(input.distanceKm) || input.distanceKm < 0.3 || input.distanceKm > 60) {
    errors.distanceKm = 'Distance must be between 0.3 and 60 km.';
  }
  if (!Number.isFinite(input.busTimeMin) || input.busTimeMin < 5 || input.busTimeMin > 180) {
    errors.busTimeMin = 'Bus ride time must be between 5 and 180 min.';
  }
  if (!Number.isFinite(input.busWalkM) || input.busWalkM < 0 || input.busWalkM > 5000) {
    errors.busWalkM = 'Bus walking leg must be between 0 and 5,000 m.';
  }
  if (!Number.isFinite(input.maxGradePct) || input.maxGradePct < 0 || input.maxGradePct > 25) {
    errors.maxGradePct = 'Terrain grade must be between 0% and 25%.';
  }
  return errors;
}

export function buildCustomRoute(input: CustomRouteInput): CampusRoute {
  const distanceKm = Number(input.distanceKm.toFixed(1));
  const walkMin = Math.round(distanceKm * 12.5);
  const driveMin = Math.max(6, Math.round(distanceKm * 1.9 + 5));
  const busRide = Math.round(input.busTimeMin);
  const busWalkMin = Math.round(input.busWalkM / 75);
  const id = `custom-${Date.now()}`;
  const isAccessibleWalk = input.maxGradePct <= 8.0;

  return {
    id,
    shortLabel: `${input.origin.trim()} → ${input.destination.trim()}`,
    origin: input.origin.trim(),
    destination: input.destination.trim(),
    corridorSummary: 'Custom user route',
    distanceKm,
    terrainNote: `Max pedestrian grade ${input.maxGradePct.toFixed(1)}%${
      isAccessibleWalk ? ' (within ramp guidance)' : ' (steep slope)'
    }`,
    isCustom: true,
    evidenceTakeaway: `Custom ${distanceKm} km route comparing door-to-door time, cost, and accessibility across all four modes.`,
    impracticalTriggerSummary:
      input.busTransfers > 0 || !input.stepFreeBus
        ? 'Bus route may fail strict accessibility or no-transfer filters.'
        : 'Walking becomes impractical if total time exceeds your commute limit.',
    modes: {
      walking: {
        mode: 'walking',
        serviceName: 'Direct Walk',
        distanceKm,
        walkDistanceM: Math.round(distanceKm * 1000),
        transfers: 0,
        stepFree: isAccessibleWalk,
        maxGradePct: input.maxGradePct,
        accessibilitySummary: isAccessibleWalk
          ? 'Estimated paved pedestrian route'
          : `Steep grade (${input.maxGradePct.toFixed(1)}%) exceeds standard ramp threshold`,
        accessibilityIssue: isAccessibleWalk
          ? undefined
          : `Terrain slope (${input.maxGradePct.toFixed(1)}%) exceeds 8% accessible guidance`,
        schedules: {
          peak: { walkMin, waitMin: 0, rideMin: 0, departureExample: 'Leave anytime' },
          midday: { walkMin, waitMin: 0, rideMin: 0, departureExample: 'Leave anytime' },
          late: { walkMin: walkMin + 3, waitMin: 0, rideMin: 0, departureExample: 'Leave anytime' },
        },
        costOverride: 0,
        legsNote: `Direct ${distanceKm} km pedestrian path`,
        schematicStops: [input.origin.trim(), input.destination.trim()],
        impracticalScenarioHint: `Takes ~${walkMin} min on foot.`,
      },
      bus: {
        mode: 'bus',
        serviceName: input.busTransfers > 0 ? 'Bus + Transfer' : 'Direct Bus',
        distanceKm: Number((distanceKm * 1.15).toFixed(1)),
        walkDistanceM: Math.round(input.busWalkM),
        transfers: input.busTransfers,
        stepFree: input.stepFreeBus,
        maxGradePct: input.stepFreeBus ? Math.min(4, input.maxGradePct) : Math.max(10, input.maxGradePct),
        accessibilitySummary: input.stepFreeBus
          ? 'Step-free boarding assumed'
          : 'Not marked step-free at stop or transfer',
        accessibilityIssue: input.stepFreeBus ? undefined : 'Contains non-step-free stop or transfer link',
        schedules: {
          peak: { walkMin: busWalkMin, waitMin: input.busTransfers > 0 ? 11 : 6, rideMin: busRide, headwayMin: 15, departureExample: '08:30 · every 15 min' },
          midday: { walkMin: busWalkMin, waitMin: input.busTransfers > 0 ? 15 : 10, rideMin: Math.max(5, busRide - 2), headwayMin: 20, departureExample: '12:30 · every 20 min' },
          late: { walkMin: busWalkMin, waitMin: input.busTransfers > 0 ? 28 : 20, rideMin: Math.max(5, busRide - 2), headwayMin: 45, departureExample: '21:45 · every 45 min' },
        },
        legsNote: `${Math.round(input.busWalkM)} m total walking · ${input.busTransfers} transfer(s)`,
        schematicStops:
          input.busTransfers > 0
            ? [input.origin.trim(), 'Transfer Hub', input.destination.trim()]
            : [input.origin.trim(), 'Bus Corridor', input.destination.trim()],
        impracticalScenarioHint: 'Evening headways double average wait times.',
      },
      shared: {
        mode: 'shared',
        serviceName: 'Carpool / Shared Ride',
        distanceKm,
        walkDistanceM: 120,
        transfers: 0,
        stepFree: true,
        maxGradePct: 2,
        accessibilitySummary: 'Curb-to-curb pickup and drop-off',
        schedules: {
          peak: { walkMin: 2, waitMin: 6, rideMin: driveMin, headwayMin: 10, departureExample: '08:30 · est. pickup' },
          midday: { walkMin: 2, waitMin: 5, rideMin: Math.max(5, driveMin - 3), headwayMin: 8, departureExample: '12:30 · est. pickup' },
          late: { walkMin: 2, waitMin: 7, rideMin: Math.max(5, driveMin - 4), headwayMin: 10, departureExample: '21:45 · est. pickup' },
        },
        legsNote: 'Shared passenger vehicle using edited occupancy factor',
        schematicStops: [input.origin.trim(), 'Shared Pickup', input.destination.trim()],
        impracticalScenarioHint: 'Requires co-rider schedule alignment.',
      },
      private: {
        mode: 'private',
        serviceName: 'Personal Vehicle',
        distanceKm,
        walkDistanceM: 220,
        transfers: 0,
        stepFree: true,
        maxGradePct: 2,
        accessibilitySummary: 'Direct drive to campus parking with elevator access',
        schedules: {
          peak: { walkMin: 3, waitMin: 3, rideMin: driveMin, departureExample: 'Leave 08:30' },
          midday: { walkMin: 3, waitMin: 2, rideMin: Math.max(5, driveMin - 3), departureExample: 'Leave 12:30' },
          late: { walkMin: 3, waitMin: 1, rideMin: Math.max(5, driveMin - 4), departureExample: 'Leave 21:45' },
        },
        legsNote: 'Personal vehicle with editable fuel & parking assumptions',
        schematicStops: [input.origin.trim(), 'Campus Lot', input.destination.trim()],
        impracticalScenarioHint: 'Highest emissions when driving solo.',
      },
    },
  };
}
