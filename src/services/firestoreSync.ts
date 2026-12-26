import type { User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase';
import {
  CampusRoute,
  EmissionFactorConfig,
  SavedTranscriptRecord,
} from '../types';
import { DEFAULT_EMISSION_FACTORS } from '../data/routes';
import { buildCustomRoute, sanitizePositive } from '../utils/emissions';

function clampStr(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now()}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export async function upsertUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  try {
    const payload: Record<string, unknown> = {
      userId: user.uid,
      displayName: clampStr(user.displayName || 'CampusWay User', 80),
      updatedAt: serverTimestamp(),
    };
    if (user.photoURL && user.photoURL.length <= 512) {
      payload.photoUrl = user.photoURL;
    }
    await setDoc(doc(db, 'users', user.uid), payload, { merge: false });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveFactorPreferences(
  userId: string,
  factors: EmissionFactorConfig
): Promise<void> {
  const path = `users/${userId}/preferences/factors`;
  try {
    await setDoc(doc(db, 'users', userId, 'preferences', 'factors'), {
      userId,
      busFleetPreset: factors.bus.fleetPreset,
      busGramsPerVehKm: sanitizePositive(factors.bus.gramsPerVehKm, 822, 0, 2500),
      busOccupancy: sanitizePositive(factors.bus.occupancy, 22, 1, 150),
      busFarePerTrip: sanitizePositive(factors.bus.farePerTrip, 1.5, 0, 30),
      sharedVehiclePreset: factors.shared.vehiclePreset,
      sharedGramsPerVehKm: sanitizePositive(factors.shared.gramsPerVehKm, 171, 0, 1000),
      sharedOccupancy: sanitizePositive(factors.shared.occupancy, 3, 1, 15),
      sharedDeadheadMultiplier: sanitizePositive(factors.shared.deadheadMultiplier, 1.12, 1, 2.5),
      sharedCostPerKm: sanitizePositive(factors.shared.costPerKm, 0.28, 0, 5),
      sharedBaseFee: sanitizePositive(factors.shared.baseFee, 1.25, 0, 30),
      privateFuelPreset: factors.private.fuelPreset,
      privateGramsPerVehKm: sanitizePositive(factors.private.gramsPerVehKm, 171, 0, 1000),
      privateOccupancy: sanitizePositive(factors.private.occupancy, 1, 1, 10),
      privateFuelCostPerKm: sanitizePositive(factors.private.fuelCostPerKm, 0.24, 0, 5),
      privateParkingPerTrip: sanitizePositive(factors.private.parkingPerTrip, 3.0, 0, 100),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadFactorPreferences(
  userId: string
): Promise<EmissionFactorConfig | null> {
  const path = `users/${userId}/preferences/factors`;
  try {
    const snap = await getDoc(doc(db, 'users', userId, 'preferences', 'factors'));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      walking: { ...DEFAULT_EMISSION_FACTORS.walking },
      bus: {
        fleetPreset: d.busFleetPreset ?? DEFAULT_EMISSION_FACTORS.bus.fleetPreset,
        gramsPerVehKm: Number(d.busGramsPerVehKm ?? DEFAULT_EMISSION_FACTORS.bus.gramsPerVehKm),
        occupancy: Number(d.busOccupancy ?? DEFAULT_EMISSION_FACTORS.bus.occupancy),
        farePerTrip: Number(d.busFarePerTrip ?? DEFAULT_EMISSION_FACTORS.bus.farePerTrip),
        label: DEFAULT_EMISSION_FACTORS.bus.label,
      },
      shared: {
        vehiclePreset: d.sharedVehiclePreset ?? DEFAULT_EMISSION_FACTORS.shared.vehiclePreset,
        gramsPerVehKm: Number(d.sharedGramsPerVehKm ?? DEFAULT_EMISSION_FACTORS.shared.gramsPerVehKm),
        occupancy: Number(d.sharedOccupancy ?? DEFAULT_EMISSION_FACTORS.shared.occupancy),
        deadheadMultiplier: Number(
          d.sharedDeadheadMultiplier ?? DEFAULT_EMISSION_FACTORS.shared.deadheadMultiplier
        ),
        costPerKm: Number(d.sharedCostPerKm ?? DEFAULT_EMISSION_FACTORS.shared.costPerKm),
        baseFee: Number(d.sharedBaseFee ?? DEFAULT_EMISSION_FACTORS.shared.baseFee),
        label: DEFAULT_EMISSION_FACTORS.shared.label,
      },
      private: {
        fuelPreset: d.privateFuelPreset ?? DEFAULT_EMISSION_FACTORS.private.fuelPreset,
        gramsPerVehKm: Number(
          d.privateGramsPerVehKm ?? DEFAULT_EMISSION_FACTORS.private.gramsPerVehKm
        ),
        occupancy: Number(d.privateOccupancy ?? DEFAULT_EMISSION_FACTORS.private.occupancy),
        fuelCostPerKm: Number(
          d.privateFuelCostPerKm ?? DEFAULT_EMISSION_FACTORS.private.fuelCostPerKm
        ),
        parkingPerTrip: Number(
          d.privateParkingPerTrip ?? DEFAULT_EMISSION_FACTORS.private.parkingPerTrip
        ),
        label: DEFAULT_EMISSION_FACTORS.private.label,
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCustomRoute(userId: string, route: CampusRoute): Promise<void> {
  const safeId = route.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || makeSafeId('route');
  const path = `users/${userId}/customRoutes/${safeId}`;
  try {
    await setDoc(doc(db, 'users', userId, 'customRoutes', safeId), {
      routeId: safeId,
      userId,
      origin: clampStr(route.origin, 80) || 'Origin',
      destination: clampStr(route.destination, 80) || 'Destination',
      distanceKm: sanitizePositive(route.distanceKm, 3, 0.2, 80),
      busWaitMin: sanitizePositive(route.modes.bus.schedules.peak.waitMin, 6, 0, 120),
      busRideMin: sanitizePositive(route.modes.bus.schedules.peak.rideMin, 15, 0, 240),
      busStepFree: Boolean(route.modes.bus.stepFree),
      busTransfers: sanitizePositive(route.modes.bus.transfers, 0, 0, 5),
      busMaxGradePct: sanitizePositive(route.modes.walking.maxGradePct, 3, 0, 30),
      privateDriveMin: sanitizePositive(route.modes.private.schedules.peak.rideMin, 12, 1, 240),
      notes: clampStr(route.corridorSummary, 240),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function loadCustomRoutesFromCloud(userId: string): Promise<CampusRoute[]> {
  const path = `users/${userId}/customRoutes`;
  try {
    const q = query(collection(db, path), where('userId', '==', userId), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      const rebuilt = buildCustomRoute({
        origin: String(d.origin || 'Origin'),
        destination: String(d.destination || 'Destination'),
        distanceKm: Number(d.distanceKm || 3),
        busTimeMin: Number(d.busRideMin || 15),
        busTransfers: Number(d.busTransfers || 0),
        stepFreeBus: Boolean(d.busStepFree ?? true),
        busWalkM: 350,
        maxGradePct: Number(d.busMaxGradePct || 3),
      });
      return {
        ...rebuilt,
        id: String(d.routeId || docSnap.id),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteCustomRouteFromCloud(
  userId: string,
  routeId: string
): Promise<void> {
  const safeId = routeId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const path = `users/${userId}/customRoutes/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'customRoutes', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveTranscriptToCloud(
  userId: string,
  entry: {
    kind: 'voice' | 'translate' | 'transcribe';
    title: string;
    languageCode?: string;
    text: string;
    translationText?: string;
  }
): Promise<SavedTranscriptRecord> {
  const transcriptId = makeSafeId(entry.kind);
  const path = `users/${userId}/transcripts/${transcriptId}`;
  const cleanTitle = clampStr(entry.title, 120) || 'Saved note';
  const cleanText = clampStr(entry.text, 12000);
  if (!cleanText) {
    throw new Error('Cannot save an empty transcript.');
  }
  const payload: Record<string, unknown> = {
    transcriptId,
    userId,
    kind: entry.kind,
    title: cleanTitle,
    text: cleanText,
    createdAt: serverTimestamp(),
  };
  if (entry.languageCode) {
    payload.languageCode = clampStr(entry.languageCode, 24);
  }
  if (entry.translationText) {
    payload.translationText = clampStr(entry.translationText, 12000);
  }
  try {
    await setDoc(doc(db, 'users', userId, 'transcripts', transcriptId), payload);
    return {
      transcriptId,
      userId,
      kind: entry.kind,
      title: cleanTitle,
      languageCode: entry.languageCode ? clampStr(entry.languageCode, 24) : undefined,
      text: cleanText,
      translationText: entry.translationText
        ? clampStr(entry.translationText, 12000)
        : undefined,
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function loadTranscriptsFromCloud(
  userId: string
): Promise<SavedTranscriptRecord[]> {
  const path = `users/${userId}/transcripts`;
  try {
    const q = query(collection(db, path), where('userId', '==', userId), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => {
        const d = docSnap.data();
        const ts = d.createdAt instanceof Timestamp ? d.createdAt.toMillis() : Date.now();
        return {
          transcriptId: String(d.transcriptId || docSnap.id),
          userId: String(d.userId || userId),
          kind: d.kind as 'voice' | 'translate' | 'transcribe',
          title: String(d.title || 'Saved note'),
          languageCode: d.languageCode ? String(d.languageCode) : undefined,
          text: String(d.text || ''),
          translationText: d.translationText ? String(d.translationText) : undefined,
          createdAtMs: ts,
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteTranscriptFromCloud(
  userId: string,
  transcriptId: string
): Promise<void> {
  const safeId = transcriptId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const path = `users/${userId}/transcripts/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'transcripts', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
