import { useState } from 'react';
import { Box, MapPin } from 'lucide-react';
import { CampusRoute, DepartureWindow } from '../types';
import { CampusMapView } from './CampusMapView';
import { CampusScene3D } from './CampusScene3D';

interface ExploreViewProps {
  routes: CampusRoute[];
  selectedRouteId: string;
  onSelectRoute: (routeId: string) => void;
  departureWindow: DepartureWindow;
  onChangeDeparture: (w: DepartureWindow) => void;
}

type ExploreTab = 'map' | 'scene';

export function ExploreView({
  routes,
  selectedRouteId,
  onSelectRoute,
  departureWindow,
  onChangeDeparture,
}: ExploreViewProps) {
  const [tab, setTab] = useState<ExploreTab>('map');
  const activeRoute = routes.find((r) => r.id === selectedRouteId) ?? routes[0];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-hairline pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-[-0.015em] text-ink">
            Explore routes
          </h1>
          <p className="text-sm text-ink-secondary mt-1">
            Inspect live transit stops and distances on the map, or preview terrain slope and mode speeds in 3D.
          </p>
        </div>

        <div className="inline-flex p-1 bg-surface-subtle rounded-lg self-start sm:self-auto" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'map'}
            onClick={() => setTab('map')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'map' ? 'bg-surface text-ink shadow-sm' : 'text-ink-secondary hover:text-ink'
            }`}
          >
            <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
            Map & Grounding
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'scene'}
            onClick={() => setTab('scene')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'scene' ? 'bg-surface text-ink shadow-sm' : 'text-ink-secondary hover:text-ink'
            }`}
          >
            <Box className="w-3.5 h-3.5" aria-hidden="true" />
            3D Corridor
          </button>
        </div>
      </div>

      {tab === 'map' ? (
        <CampusMapView />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {routes.map((r) => {
                const active = r.id === activeRoute.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => onSelectRoute(r.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                      active
                        ? 'bg-transit text-white border-transit'
                        : 'bg-surface text-ink-secondary border-hairline hover:text-ink'
                    }`}
                  >
                    {r.shortLabel}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-ink-muted mr-1">Schedule:</span>
              {(['peak', 'midday', 'late'] as DepartureWindow[]).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => onChangeDeparture(w)}
                  className={`px-2.5 py-1 rounded-md font-medium capitalize cursor-pointer ${
                    departureWindow === w
                      ? 'bg-transit-soft text-transit'
                      : 'bg-surface-subtle text-ink-secondary hover:text-ink'
                  }`}
                >
                  {w}
                </button>
              ))}
            </div>
          </div>

          <CampusScene3D route={activeRoute} departureWindow={departureWindow} />
        </div>
      )}
    </div>
  );
}
