import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_EMISSION_FACTORS, SAMPLE_ROUTES } from '../data/routes';
import {
  buildCustomRoute,
  calculateModeCostPerTrip,
  calculateModeEmissionsPerTrip,
  compareRoute,
  evaluateModePracticality,
  getScopeMultiplier,
  validateCustomRouteInput,
} from './emissions';
import { AccessibilityConstraints } from '../types';

const defaultConstraints: AccessibilityConstraints = {
  stepFreeRequired: false,
  maxWalkM: 20000,
  avoidTransfers: false,
  maxTravelMin: 60,
  weatherSensitive: false,
};

test('shared ride emissions account for deadhead multiplier and occupancy', () => {
  const result = calculateModeEmissionsPerTrip('shared', 10, DEFAULT_EMISSION_FACTORS);
  // (10 * 1.12 * 171) / 3 = 638.4
  assert.ok(Math.abs(result.grams - 638.4) < 0.01);
});

test('bus emissions divide vehicle-km rate by occupancy', () => {
  const result = calculateModeEmissionsPerTrip('bus', 10, DEFAULT_EMISSION_FACTORS);
  // (10 * 822) / 22 = 373.636...
  assert.ok(Math.abs(result.grams - 373.636) < 0.05);
});

test('walking defaults to zero direct emissions', () => {
  const result = calculateModeEmissionsPerTrip('walking', 5.2, DEFAULT_EMISSION_FACTORS);
  assert.equal(result.grams, 0);
});

test('cost scales accurately with occupancy and parking', () => {
  const privateCost = calculateModeCostPerTrip('private', 10, undefined, DEFAULT_EMISSION_FACTORS);
  // 10 * 0.24 + 3.0 = 5.4
  assert.ok(Math.abs(privateCost - 5.4) < 0.01);

  const sharedCost = calculateModeCostPerTrip('shared', 10, undefined, DEFAULT_EMISSION_FACTORS);
  // (1.25 + 10 * 1.12 * 0.28 + 3.0) / 3 = (1.25 + 3.136 + 3.0) / 3 = 2.462
  assert.ok(Math.abs(sharedCost - 2.462) < 0.01);
});

test('practicality flags step-free failure and transfer violation', () => {
  const result = evaluateModePracticality({
    mode: 'bus',
    totalMin: 50,
    walkDistanceM: 760,
    transfers: 1,
    stepFree: false,
    maxGradePct: 14,
    waitMin: 12,
    headwayMin: 20,
    accessibilityIssue: '14% ramp slope',
    constraints: {
      ...defaultConstraints,
      stepFreeRequired: true,
      avoidTransfers: true,
      maxTravelMin: 45,
    },
    departureWindow: 'peak',
  });

  assert.equal(result.status, 'impractical');
  assert.equal(result.reasons.length, 3);
});

test('Westview route blocks bus & walking under step-free and 45 min cap, recommending shared ride', () => {
  const westview = SAMPLE_ROUTES[2];
  const comparison = compareRoute(
    westview,
    DEFAULT_EMISSION_FACTORS,
    { ...defaultConstraints, stepFreeRequired: true, maxTravelMin: 45 },
    'peak',
    'one-way'
  );

  const walk = comparison.modes.find((m) => m.mode === 'walking')!;
  const bus = comparison.modes.find((m) => m.mode === 'bus')!;
  const shared = comparison.modes.find((m) => m.mode === 'shared')!;

  assert.equal(walk.status, 'impractical');
  assert.equal(bus.status, 'impractical');
  assert.equal(shared.status, 'recommended');
  assert.equal(comparison.lowerEmissionBlocked, true);
  assert.ok(comparison.blockedExplanation !== null);
});

test('Oakridge short route recommends walking under normal constraints', () => {
  const oakridge = SAMPLE_ROUTES[0];
  const comparison = compareRoute(
    oakridge,
    DEFAULT_EMISSION_FACTORS,
    defaultConstraints,
    'peak',
    'one-way'
  );

  assert.equal(comparison.recommendedMode?.mode, 'walking');
  assert.equal(comparison.recommendedMode?.emissionsPerTripG, 0);
  assert.equal(comparison.lowerEmissionBlocked, false);
});

test('weekly scope multiplies emissions and costs by 10', () => {
  const midtown = SAMPLE_ROUTES[1];
  const oneWay = compareRoute(midtown, DEFAULT_EMISSION_FACTORS, defaultConstraints, 'peak', 'one-way');
  const weekly = compareRoute(midtown, DEFAULT_EMISSION_FACTORS, defaultConstraints, 'peak', 'weekly');

  assert.equal(getScopeMultiplier('weekly'), 10);
  assert.ok(
    Math.abs(weekly.privateBaseline.emissionsDisplayG - oneWay.privateBaseline.emissionsDisplayG * 10) < 0.01
  );
  assert.ok(Math.abs(weekly.privateBaseline.costDisplay - oneWay.privateBaseline.costDisplay * 10) < 0.01);
});

test('late evening on Midtown corridor pushes Express Bus 14 into trade-off / low-frequency warning', () => {
  const midtown = SAMPLE_ROUTES[1];
  const lateComp = compareRoute(midtown, DEFAULT_EMISSION_FACTORS, defaultConstraints, 'late', 'one-way');
  const bus = lateComp.modes.find((m) => m.mode === 'bus')!;
  assert.ok(bus.totalMin >= 45);
  assert.ok(bus.warnings.some((w) => w.includes('45 min')));
});

test('custom route validation catches empty and out-of-range inputs', () => {
  const invalidErrors = validateCustomRouteInput({
    origin: '',
    destination: '   ',
    distanceKm: 0.1,
    busTimeMin: 200,
    busTransfers: 0,
    stepFreeBus: true,
    busWalkM: 6000,
    maxGradePct: 30,
  });

  assert.ok(invalidErrors.origin);
  assert.ok(invalidErrors.destination);
  assert.ok(invalidErrors.distanceKm);
  assert.ok(invalidErrors.busTimeMin);
  assert.ok(invalidErrors.busWalkM);
  assert.ok(invalidErrors.maxGradePct);

  const valid = buildCustomRoute({
    origin: 'North Station',
    destination: 'Arts Hall',
    distanceKm: 4.5,
    busTimeMin: 18,
    busTransfers: 0,
    stepFreeBus: true,
    busWalkM: 350,
    maxGradePct: 3,
  });
  assert.equal(valid.distanceKm, 4.5);
  assert.equal(valid.isCustom, true);
});
