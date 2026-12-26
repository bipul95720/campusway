import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { AddRouteDialog } from './components/AddRouteDialog';
import { AssistantView } from './components/AssistantView';
import { ComparisonPanel } from './components/ComparisonPanel';
import { EvidenceView } from './components/EvidenceView';
import { ExploreView } from './components/ExploreView';
import { FactorsPanel } from './components/FactorsPanel';
import { MethodologyView } from './components/MethodologyView';
import { TopBar } from './components/TopBar';
import { useFirebase } from './contexts/FirebaseContext';
import { DEFAULT_EMISSION_FACTORS, SAMPLE_ROUTES } from './data/routes';
import {
  deleteCustomRouteFromCloud,
  loadCustomRoutesFromCloud,
  loadFactorPreferences,
  saveCustomRoute,
  saveFactorPreferences,
} from './services/firestoreSync';
import {
  AccessibilityConstraints,
  AppView,
  CampusRoute,
  DepartureWindow,
  EmissionFactorConfig,
  TransportMode,
  TripScope,
} from './types';
import { compareRoute } from './utils/emissions';

const STORAGE_FACTORS_KEY = 'campusway_factors_v1';
const STORAGE_CUSTOM_ROUTES_KEY = 'campusway_custom_routes_v1';
const GMP_QUOTA_URL =
  'https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors';

const DEFAULT_CONSTRAINTS: AccessibilityConstraints = {
  stepFreeRequired: false,
  maxWalkM: 20000,
  avoidTransfers: false,
  maxTravelMin: 60,
  weatherSensitive: false,
};

function loadStoredFactors(): EmissionFactorConfig {
  try {
    const raw = localStorage.getItem(STORAGE_FACTORS_KEY);
    if (!raw) return DEFAULT_EMISSION_FACTORS;
    const parsed = JSON.parse(raw) as Partial<EmissionFactorConfig>;
    return {
      walking: { ...DEFAULT_EMISSION_FACTORS.walking, ...parsed.walking },
      bus: { ...DEFAULT_EMISSION_FACTORS.bus, ...parsed.bus },
      shared: { ...DEFAULT_EMISSION_FACTORS.shared, ...parsed.shared },
      private: { ...DEFAULT_EMISSION_FACTORS.private, ...parsed.private },
    };
  } catch {
    return DEFAULT_EMISSION_FACTORS;
  }
}

function loadCustomRoutes(): CampusRoute[] {
  try {
    const raw = localStorage.getItem(STORAGE_CUSTOM_ROUTES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const { user, authReady, authError, clearAuthError } = useFirebase();
  const [activeView, setActiveView] = useState<AppView>('compare');
  const [factors, setFactors] = useState<EmissionFactorConfig>(loadStoredFactors);
  const [customRoutes, setCustomRoutes] = useState<CampusRoute[]>(loadCustomRoutes);
  const [selectedRouteId, setSelectedRouteId] = useState<string>(SAMPLE_ROUTES[2].id);
  const [departureWindow, setDepartureWindow] = useState<DepartureWindow>('peak');
  const [scope, setScope] = useState<TripScope>('one-way');
  const [constraints, setConstraints] = useState<AccessibilityConstraints>(DEFAULT_CONSTRAINTS);
  const [selectedMode, setSelectedMode] = useState<TransportMode>('bus');
  const [isAddRouteOpen, setIsAddRouteOpen] = useState(false);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  const cloudLoadedUidRef = useRef<string | null>(null);
  const lastSavedFactorsRef = useRef<string>('');

  const allRoutes = useMemo(() => [...SAMPLE_ROUTES, ...customRoutes], [customRoutes]);

  // Listen for Google Maps Platform quota events
  useEffect(() => {
    const onQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  // Load cloud preferences and custom routes once per signed-in user
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) {
      cloudLoadedUidRef.current = null;
      return;
    }
    if (cloudLoadedUidRef.current === user.uid) return;
    cloudLoadedUidRef.current = user.uid;

    let cancelled = false;
    void Promise.all([
      loadFactorPreferences(user.uid),
      loadCustomRoutesFromCloud(user.uid),
    ])
      .then(([cloudFactors, cloudRoutes]) => {
        if (cancelled) return;
        if (cloudFactors) {
          lastSavedFactorsRef.current = JSON.stringify(cloudFactors);
          setFactors(cloudFactors);
        }
        if (cloudRoutes.length > 0) {
          setCustomRoutes((prev) => {
            const byId = new Set(cloudRoutes.map((r) => r.id));
            return [...cloudRoutes, ...prev.filter((r) => !byId.has(r.id))];
          });
        }
      })
      .catch((err) => {
        console.error('Could not load cloud CampusWay state:', err);
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  // Always keep local cache synced
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_FACTORS_KEY, JSON.stringify(factors));
    } catch {
      // ignore storage quota failures
    }
  }, [factors]);

  // Debounced cloud save for factor edits (>= 1.2s)
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) return;
    const serialized = JSON.stringify(factors);
    if (serialized === lastSavedFactorsRef.current) return;
    const timer = window.setTimeout(() => {
      lastSavedFactorsRef.current = serialized;
      void saveFactorPreferences(user.uid, factors).catch((err) => {
        console.error('Could not save factors to cloud:', err);
      });
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [authReady, user, factors]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CUSTOM_ROUTES_KEY, JSON.stringify(customRoutes));
    } catch {
      // ignore storage quota failures
    }
  }, [customRoutes]);

  const activeRoute = useMemo(
    () => allRoutes.find((r) => r.id === selectedRouteId) ?? allRoutes[0],
    [allRoutes, selectedRouteId]
  );

  const comparison = useMemo(
    () => compareRoute(activeRoute, factors, constraints, departureWindow, scope),
    [activeRoute, factors, constraints, departureWindow, scope]
  );

  function handleAddRoute(route: CampusRoute) {
    setCustomRoutes((prev) => [...prev, route]);
    setSelectedRouteId(route.id);
    setSelectedMode('bus');
    setActiveView('compare');
    if (user && user.emailVerified) {
      void saveCustomRoute(user.uid, route).catch((err) => {
        console.error('Could not persist custom route:', err);
      });
    }
  }

  function handleDeleteCustomRoute(routeId: string) {
    setCustomRoutes((prev) => prev.filter((r) => r.id !== routeId));
    if (selectedRouteId === routeId) {
      setSelectedRouteId(SAMPLE_ROUTES[0].id);
    }
    if (user && user.emailVerified) {
      void deleteCustomRouteFromCloud(user.uid, routeId).catch((err) => {
        console.error('Could not delete custom route from cloud:', err);
      });
    }
  }

  function handleInspectRoute(
    routeId: string,
    options?: { departure?: DepartureWindow; constraints?: Partial<AccessibilityConstraints> }
  ) {
    setSelectedRouteId(routeId);
    if (options?.departure) {
      setDepartureWindow(options.departure);
    }
    if (options?.constraints) {
      setConstraints((prev) => ({ ...prev, ...options.constraints }));
    }
    setActiveView('compare');
  }

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink">
      {mapsQuotaExceeded && (
        <div
          role="alert"
          className="sticky top-0 z-40 bg-amber-soft border-b border-amber-text/20 text-amber-text px-4 py-2 text-xs flex items-center justify-center gap-2"
        >
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>
            Google Maps demo quota exceeded. Some live map tiles or routes may be temporarily limited.{' '}
            <a
              href={GMP_QUOTA_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-medium"
            >
              Learn how to configure your own key
            </a>
          </span>
        </div>
      )}

      {authError && (
        <div
          role="alert"
          className="bg-crimson-soft border-b border-crimson-text/20 text-crimson-text px-4 py-2 text-xs flex items-center justify-between gap-2"
        >
          <span>{authError}</span>
          <button
            type="button"
            onClick={clearAuthError}
            aria-label="Dismiss sign-in notice"
            className="cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <TopBar
        activeView={activeView}
        onSelectView={setActiveView}
        onOpenAddRoute={() => setIsAddRouteOpen(true)}
      />

      <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-8 py-5">
        {activeView === 'compare' && (
          <ComparisonPanel
            routes={allRoutes}
            selectedRouteId={activeRoute.id}
            onSelectRoute={setSelectedRouteId}
            onDeleteCustomRoute={handleDeleteCustomRoute}
            departureWindow={departureWindow}
            onChangeDeparture={setDepartureWindow}
            scope={scope}
            onChangeScope={setScope}
            constraints={constraints}
            onChangeConstraints={setConstraints}
            comparison={comparison}
            selectedMode={selectedMode}
            onSelectMode={setSelectedMode}
            onNavigateFactors={() => setActiveView('factors')}
          />
        )}

        {activeView === 'explore' && (
          <ExploreView
            routes={allRoutes}
            selectedRouteId={activeRoute.id}
            onSelectRoute={setSelectedRouteId}
            departureWindow={departureWindow}
            onChangeDeparture={setDepartureWindow}
          />
        )}

        {activeView === 'assistant' && (
          <AssistantView
            routes={allRoutes}
            onInspectRoute={(id) => handleInspectRoute(id)}
          />
        )}

        {activeView === 'factors' && (
          <FactorsPanel
            factors={factors}
            onChangeFactors={setFactors}
            routes={allRoutes}
            constraints={constraints}
            onOpenCompare={() => setActiveView('compare')}
          />
        )}

        {activeView === 'evidence' && (
          <EvidenceView
            routes={allRoutes}
            factors={factors}
            onInspectRoute={handleInspectRoute}
          />
        )}

        {activeView === 'methodology' && (
          <MethodologyView onOpenFactors={() => setActiveView('factors')} />
        )}
      </main>

      <footer className="border-t border-hairline bg-surface mt-8">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-8 py-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-ink-muted">
          <span>CampusWay · Illustrative campus schedules & editable emission factors</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setActiveView('explore')}
              className="hover:text-ink transition-colors cursor-pointer"
            >
              Map & 3D
            </button>
            <button
              type="button"
              onClick={() => setActiveView('evidence')}
              className="hover:text-ink transition-colors cursor-pointer"
            >
              3-route evidence
            </button>
            <button
              type="button"
              onClick={() => setActiveView('methodology')}
              className="hover:text-ink transition-colors cursor-pointer"
            >
              Methodology
            </button>
          </div>
        </div>
      </footer>

      <AddRouteDialog
        open={isAddRouteOpen}
        onClose={() => setIsAddRouteOpen(false)}
        onAddRoute={handleAddRoute}
      />
    </div>
  );
}
