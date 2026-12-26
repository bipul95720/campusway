export type TransportMode = 'walking' | 'bus' | 'shared' | 'private';

export type DepartureWindow = 'peak' | 'midday' | 'late';

export type TripScope = 'one-way' | 'round-trip' | 'weekly';

export type PracticalityStatus = 'recommended' | 'practical' | 'tradeoff' | 'impractical';

export type RouteLegType = 'walk' | 'wait' | 'bus' | 'shared' | 'private' | 'transfer';

export interface RouteLeg {
  type: RouteLegType;
  label: string;
  durationMin: number;
  distanceKm?: number;
  accessibilityNote?: string;
}

export interface WindowSchedule {
  walkMin: number;
  waitMin: number;
  rideMin: number;
  headwayMin?: number;
  departureExample: string;
  delayNote?: string;
}

export interface ModeRouteProfile {
  mode: TransportMode;
  serviceName: string;
  distanceKm: number;
  walkDistanceM: number;
  transfers: number;
  stepFree: boolean;
  maxGradePct: number;
  accessibilitySummary: string;
  accessibilityIssue?: string;
  schedules: Record<DepartureWindow, WindowSchedule>;
  costOverride?: number;
  legsNote: string;
  schematicStops: string[];
  impracticalScenarioHint: string;
}

export interface CampusRoute {
  id: string;
  shortLabel: string;
  origin: string;
  destination: string;
  corridorSummary: string;
  distanceKm: number;
  terrainNote: string;
  isCustom?: boolean;
  evidenceTakeaway: string;
  impracticalTriggerSummary: string;
  modes: Record<TransportMode, ModeRouteProfile>;
}

export interface EmissionFactorConfig {
  walking: {
    gramsPerPaxKm: number;
    label: string;
  };
  bus: {
    fleetPreset: 'diesel' | 'hybrid' | 'electric' | 'custom';
    gramsPerVehKm: number;
    occupancy: number;
    farePerTrip: number;
    label: string;
  };
  shared: {
    vehiclePreset: 'sedan' | 'hybrid' | 'vanpool' | 'ev' | 'custom';
    gramsPerVehKm: number;
    occupancy: number;
    deadheadMultiplier: number;
    costPerKm: number;
    baseFee: number;
    label: string;
  };
  private: {
    fuelPreset: 'petrol' | 'suv' | 'hybrid' | 'ev' | 'custom';
    gramsPerVehKm: number;
    occupancy: number;
    fuelCostPerKm: number;
    parkingPerTrip: number;
    label: string;
  };
}

export interface AccessibilityConstraints {
  stepFreeRequired: boolean;
  maxWalkM: number; // e.g., 250, 500, 1000, 20000 (Any)
  avoidTransfers: boolean;
  maxTravelMin: number;
  weatherSensitive: boolean;
}

export interface ModeEvaluation {
  mode: TransportMode;
  serviceName: string;
  status: PracticalityStatus;
  reasons: string[];
  warnings: string[];
  walkMin: number;
  waitMin: number;
  rideMin: number;
  totalMin: number;
  headwayMin?: number;
  departureExample: string;
  distanceKm: number;
  walkDistanceM: number;
  transfers: number;
  stepFree: boolean;
  maxGradePct: number;
  accessibilitySummary: string;
  costPerTrip: number;
  costDisplay: number;
  emissionsPerTripG: number;
  emissionsDisplayG: number;
  emissionsPerKmG: number;
  deltaVsPrivateG: number;
  deltaVsPrivatePct: number;
  deltaCostVsPrivate: number;
  formulaSteps: string[];
  formulaExpression: string;
  caveatNote: string;
  isLowestEmissionPractical: boolean;
  isLowestEmissionOverall: boolean;
  schematicStops: string[];
  impracticalScenarioHint: string;
}

export interface RouteComparisonResult {
  route: CampusRoute;
  departureWindow: DepartureWindow;
  scope: TripScope;
  multiplier: number;
  modes: ModeEvaluation[];
  recommendedMode: ModeEvaluation | null;
  lowestEmissionOverall: ModeEvaluation;
  privateBaseline: ModeEvaluation;
  savingsVsPrivateG: number;
  savingsVsPrivatePct: number;
  savingsCostVsPrivate: number;
  lowerEmissionBlocked: boolean;
  blockedExplanation: string | null;
}

export type AppView = 'compare' | 'explore' | 'assistant' | 'factors' | 'evidence' | 'methodology';

export interface SavedTranscriptRecord {
  transcriptId: string;
  userId: string;
  kind: 'voice' | 'translate' | 'transcribe';
  title: string;
  languageCode?: string;
  text: string;
  translationText?: string;
  createdAtMs: number;
}

export interface GroundedPlace {
  name?: string;
  url: string;
  reviewSnippets?: string[];
}

export interface SemanticMatchCandidate {
  id: string;
  title: string;
  subtitle: string;
  text: string;
  routeId?: string;
}

export interface SemanticMatchResult {
  id: string;
  score: number;
}

