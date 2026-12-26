/// <reference types="google.maps" />
import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import ReactMarkdown from 'react-markdown';
import {
  ExternalLink,
  Loader2,
  LocateFixed,
  MapPin,
  Navigation,
  Search,
  Sparkles,
} from 'lucide-react';
import { GroundedPlace } from '../types';
import { isSafeHttpUrl } from '../utils/audio';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';

type TravelModeOption = 'DRIVING' | 'WALKING' | 'TRANSIT';

const DEFAULT_CENTER = { lat: 37.8719, lng: -122.2585 };

function checkQuotaError(err: unknown): void {
  const msg = err instanceof Error ? err.message : String(err);
  if (/429|RESOURCE_EXHAUSTED|OVER_QUERY_LIMIT|OverQuotaMapError|QuotaExceeded/i.test(msg)) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded', { detail: msg }));
  }
}

function usePlaceAutocomplete(inputValue: string) {
  const placesLib = useMapsLibrary('places');
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const trimmed = inputValue.trim();

  useEffect(() => {
    if (!placesLib) return;
    if (trimmed.length < 2) {
      lastFetchedKeyRef.current = null;
      setSuggestions((prev) => (prev.length > 0 ? [] : prev));
      setError(null);
      setLoading(false);
      return;
    }

    const requestKey = `${trimmed}::${retryCount}`;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    let completed = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      lastFetchedKeyRef.current = requestKey;
      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }
      setLoading(true);
      setError(null);
      AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: trimmed,
        sessionToken: sessionTokenRef.current,
      })
        .then((res) => {
          if (cancelled) return;
          completed = true;
          setSuggestions(res.suggestions);
          setLoading(false);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          completed = true;
          setSuggestions([]);
          setLoading(false);
          checkQuotaError(err);
          setError('Autocomplete unavailable.');
          console.error('Autocomplete failed:', err);
        });
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (!completed && lastFetchedKeyRef.current === requestKey) {
        lastFetchedKeyRef.current = null;
        setLoading(false);
      }
    };
  }, [placesLib, trimmed, retryCount]);

  const resetSession = useCallback(() => {
    sessionTokenRef.current = null;
    lastFetchedKeyRef.current = null;
    setSuggestions([]);
    setError(null);
  }, []);

  const retry = useCallback(() => {
    lastFetchedKeyRef.current = null;
    setError(null);
    setRetryCount((c) => c + 1);
  }, []);

  return { suggestions, loading, error, resetSession, retry };
}

interface PlaceSearchFieldProps {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (val: string) => void;
  onPickPlace: (label: string, latLng: google.maps.LatLngLiteral) => void;
}

function PlaceSearchField({
  id,
  label,
  placeholder,
  value,
  onChange,
  onPickPlace,
}: PlaceSearchFieldProps) {
  const [focused, setFocused] = useState(false);
  const { suggestions, loading, error, resetSession, retry } = usePlaceAutocomplete(
    focused ? value : ''
  );

  async function selectSuggestion(suggestion: google.maps.places.AutocompleteSuggestion) {
    const pred = suggestion.placePrediction;
    if (!pred) return;
    try {
      const place = pred.toPlace();
      await place.fetchFields({ fields: ['location', 'displayName', 'formattedAddress'] });
      const loc = place.location;
      const text = place.displayName || pred.text.text;
      if (loc) {
        onChange(text);
        onPickPlace(text, { lat: loc.lat(), lng: loc.lng() });
      }
      resetSession();
      setFocused(false);
    } catch (err) {
      checkQuotaError(err);
      console.error('fetchFields failed:', err);
    }
  }

  return (
    <div className="relative flex-1 min-w-[200px]">
      <label htmlFor={id} className="block text-[11px] font-medium text-ink-muted mb-1">
        {label}
      </label>
      <div className="relative">
        <MapPin
          className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          id={id}
          type="text"
          value={value}
          placeholder={placeholder}
          onFocus={() => setFocused(true)}
          onBlur={() => window.setTimeout(() => setFocused(false), 180)}
          onChange={(e) => onChange(e.target.value)}
          className="w-full h-9 pl-8 pr-3 text-sm bg-surface border border-hairline rounded-lg text-ink placeholder:text-ink-muted/70"
        />
      </div>
      {focused && (loading || error || suggestions.length > 0) && (
        <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-surface border border-hairline rounded-lg shadow-lg overflow-hidden max-h-56 overflow-y-auto">
          {loading && (
            <div className="px-3 py-2 text-xs text-ink-muted flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Searching places…
            </div>
          )}
          {error && (
            <div className="px-3 py-2 text-xs text-crimson-text flex items-center justify-between gap-2">
              <span>{error}</span>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={retry}
                className="underline cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}
          {!loading &&
            suggestions.map((s) => {
              const pred = s.placePrediction;
              if (!pred) return null;
              return (
                <button
                  key={pred.placeId || pred.text.text}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => void selectSuggestion(s)}
                  className="w-full text-left px-3 py-2 text-xs text-ink hover:bg-surface-subtle transition-colors border-b border-hairline/60 last:border-b-0 cursor-pointer"
                >
                  {pred.text.text}
                </button>
              );
            })}
        </div>
      )}
    </div>
  );
}

interface RouteOverlayProps {
  origin: google.maps.LatLngLiteral | null;
  destination: google.maps.LatLngLiteral | null;
  travelMode: TravelModeOption;
  onSummary: (summary: { distanceKm: number; durationMin: number } | null, error: string | null) => void;
}

function RouteOverlay({ origin, destination, travelMode, onSummary }: RouteOverlayProps) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{
    key: string;
    promise: ReturnType<typeof google.maps.routes.Route.computeRoutes>;
  } | null>(null);
  const onSummaryRef = useRef(onSummary);
  useEffect(() => {
    onSummaryRef.current = onSummary;
  });

  const originKey = origin ? `${origin.lat.toFixed(5)},${origin.lng.toFixed(5)}` : '';
  const destKey = destination ? `${destination.lat.toFixed(5)},${destination.lng.toFixed(5)}` : '';

  useEffect(() => {
    if (!originKey || !destKey) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;
      inFlightRef.current = null;
      onSummaryRef.current(null, null);
      return;
    }
    if (!routesLib || !map || !origin || !destination) return;

    const requestKey = `${originKey}->${destKey}:${travelMode}`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    let cancelled = false;
    let activePromise: ReturnType<typeof google.maps.routes.Route.computeRoutes>;

    if (inFlightRef.current?.key === requestKey) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;

      activePromise = routesLib.Route.computeRoutes({
        origin,
        destination,
        travelMode,
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      });
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) inFlightRef.current = null;
        lastFetchedKeyRef.current = requestKey;
        if (!routes || routes.length === 0) {
          onSummaryRef.current(null, 'No route returned for this travel mode.');
          return;
        }
        const primary = routes[0];
        const color =
          travelMode === 'WALKING'
            ? '#145E4A'
            : travelMode === 'TRANSIT'
              ? '#1D6FA5'
              : '#64748B';
        const lines = primary.createPolylines();
        lines.forEach((line: google.maps.Polyline) => {
          line.setOptions({ strokeColor: color, strokeWeight: 5, strokeOpacity: 0.9 });
          line.setMap(map);
        });
        polylinesRef.current = lines;
        if (primary.viewport) {
          map.fitBounds(primary.viewport, 48);
        }
        onSummaryRef.current(
          {
            distanceKm: (primary.distanceMeters ?? 0) / 1000,
            durationMin: Math.round((primary.durationMillis ?? 0) / 60000),
          },
          null
        );
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) inFlightRef.current = null;
        lastFetchedKeyRef.current = requestKey;
        checkQuotaError(err);
        onSummaryRef.current(null, 'Could not calculate route for this selection.');
        console.error('Route.computeRoutes failed:', err);
      });

    return () => {
      cancelled = true;
    };
    // Depend only on primitive keys and SDK handles
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routesLib, map, originKey, destKey, travelMode]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}

function AnchoredMarker({
  position,
  label,
  title,
  color,
}: {
  position: google.maps.LatLngLiteral;
  label: string;
  title: string;
  color: string;
}) {
  const [open, setOpen] = useState(false);
  const [markerRef, marker] = useAdvancedMarkerRef();
  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={position}
        title={title}
        onClick={() => setOpen(true)}
      >
        <Pin background={color} borderColor="#FFFFFF" glyphColor="#FFFFFF" glyph={label} />
      </AdvancedMarker>
      {open && marker && (
        <InfoWindow anchor={marker} onCloseClick={() => setOpen(false)}>
          <div className="text-xs font-medium text-ink pr-2">{title}</div>
        </InfoWindow>
      )}
    </>
  );
}

const QUICK_GROUNDING_PROMPTS = [
  'Accessible transit hubs and bus stations nearby',
  'Bike-share docks and EV charging stations near campus',
  'Coffee shops near main transit stops for commuters',
];

export function CampusMapView() {
  const [originText, setOriginText] = useState('');
  const [destText, setDestText] = useState('');
  const [originCoords, setOriginCoords] = useState<google.maps.LatLngLiteral | null>(null);
  const [destCoords, setDestCoords] = useState<google.maps.LatLngLiteral | null>(null);
  const [travelMode, setTravelMode] = useState<TravelModeOption>('TRANSIT');
  const [routeSummary, setRouteSummary] = useState<{ distanceKm: number; durationMin: number } | null>(
    null
  );
  const [routeError, setRouteError] = useState<string | null>(null);

  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);

  const [groundQuery, setGroundQuery] = useState('');
  const [groundLoading, setGroundLoading] = useState(false);
  const [groundError, setGroundError] = useState<string | null>(null);
  const [groundMarkdown, setGroundMarkdown] = useState<string | null>(null);
  const [groundPlaces, setGroundPlaces] = useState<GroundedPlace[]>([]);

  function handleUseLocation() {
    if (!navigator.geolocation) {
      setGeoMessage('Location is not supported in this browser.');
      return;
    }
    setLocating(true);
    setGeoMessage(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserCoords(coords);
        setOriginCoords(coords);
        setOriginText('My current location');
        setLocating(false);
      },
      () => {
        setLocating(false);
        setGeoMessage('Location permission declined. Search any campus or city instead.');
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  }

  async function runGrounding(queryStr: string) {
    const cleaned = queryStr.trim();
    if (!cleaned) return;
    setGroundLoading(true);
    setGroundError(null);
    try {
      const biasCoords = userCoords || originCoords || undefined;
      const res = await fetch('/api/maps/grounding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: cleaned,
          ...(biasCoords ? { latitude: biasCoords.lat, longitude: biasCoords.lng } : {}),
        }),
      });
      const data = (await res.json()) as {
        markdown?: string;
        places?: GroundedPlace[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Could not fetch map-grounded places.');
      }
      setGroundMarkdown(data.markdown || '');
      setGroundPlaces(Array.isArray(data.places) ? data.places : []);
    } catch (err) {
      setGroundError(err instanceof Error ? err.message : 'Unable to complete search.');
    } finally {
      setGroundLoading(false);
    }
  }

  function handleGroundSubmit(e: FormEvent) {
    e.preventDefault();
    void runGrounding(groundQuery);
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left: Interactive Google Map */}
      <section className="lg:col-span-7 bg-surface border border-hairline rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-hairline flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-semibold text-ink">Live route map</h2>
            <p className="text-xs text-ink-muted">
              Search real stops or buildings to compare distance and time
            </p>
          </div>
          <div className="flex items-center gap-1.5" role="group" aria-label="Travel mode">
            {(['WALKING', 'TRANSIT', 'DRIVING'] as TravelModeOption[]).map((m) => {
              const active = travelMode === m;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => setTravelMode(m)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    active
                      ? 'bg-transit text-white'
                      : 'bg-surface-subtle text-ink-secondary hover:text-ink'
                  }`}
                >
                  {m === 'WALKING' ? 'Walk' : m === 'TRANSIT' ? 'Transit' : 'Drive'}
                </button>
              );
            })}
          </div>
        </div>

        {MAPS_API_KEY ? (
          <APIProvider apiKey={MAPS_API_KEY} libraries={['places', 'routes', 'marker']}>
            <div className="px-4 py-3 bg-surface-subtle/50 border-b border-hairline flex flex-wrap items-end gap-3">
              <PlaceSearchField
                id="map-origin-input"
                label="Origin"
                placeholder="Starting stop or address"
                value={originText}
                onChange={setOriginText}
                onPickPlace={(name, pt) => {
                  setOriginText(name);
                  setOriginCoords(pt);
                }}
              />
              <PlaceSearchField
                id="map-dest-input"
                label="Destination"
                placeholder="Campus destination"
                value={destText}
                onChange={setDestText}
                onPickPlace={(name, pt) => {
                  setDestText(name);
                  setDestCoords(pt);
                }}
              />
              <button
                type="button"
                onClick={handleUseLocation}
                disabled={locating}
                className="h-9 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary bg-surface border border-hairline hover:bg-surface-subtle rounded-lg cursor-pointer shrink-0 disabled:opacity-60"
              >
                <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
                {locating ? 'Locating…' : 'Use my location'}
              </button>
            </div>

            {geoMessage && (
              <div className="px-4 py-2 text-xs text-amber-text bg-amber-soft/60 border-b border-hairline">
                {geoMessage}
              </div>
            )}

            <div className="relative h-[430px] w-full">
              <GoogleMap
                mapId="DEMO_MAP_ID"
                defaultCenter={DEFAULT_CENTER}
                defaultZoom={13}
                gestureHandling="greedy"
                disableDefaultUI={false}
                streetViewControl={false}
                mapTypeControl={false}
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                className="w-full h-full"
              >
                {originCoords && (
                  <AnchoredMarker
                    position={originCoords}
                    label="A"
                    title={originText || 'Origin'}
                    color="#145E4A"
                  />
                )}
                {destCoords && (
                  <AnchoredMarker
                    position={destCoords}
                    label="B"
                    title={destText || 'Destination'}
                    color="#1D6FA5"
                  />
                )}
                <RouteOverlay
                  origin={originCoords}
                  destination={destCoords}
                  travelMode={travelMode}
                  onSummary={(sum, err) => {
                    setRouteSummary(sum);
                    setRouteError(err);
                  }}
                />
              </GoogleMap>
            </div>

            {(routeSummary || routeError) && (
              <div className="px-4 py-3 border-t border-hairline bg-surface flex flex-wrap items-center justify-between gap-2 text-xs">
                {routeSummary ? (
                  <div className="flex items-center gap-4 tabular-nums">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                      <Navigation className="w-3.5 h-3.5 text-transit" aria-hidden="true" />
                      {routeSummary.distanceKm.toFixed(1)} km
                    </span>
                    <span className="text-ink-secondary">
                      Est. <strong className="text-ink">{routeSummary.durationMin} min</strong> (
                      {travelMode.toLowerCase()})
                    </span>
                  </div>
                ) : (
                  <span className="text-crimson-text">{routeError}</span>
                )}
                <span className="text-ink-muted">Live estimate via Google Maps Platform</span>
              </div>
            )}
          </APIProvider>
        ) : (
          <div className="p-8 text-center space-y-2">
            <p className="text-sm font-medium text-ink">Google Maps key unavailable</p>
            <p className="text-xs text-ink-muted max-w-md mx-auto">
              Interactive map tiles require a configured Maps API key. You can still query nearby
              places using the grounded search panel on the right.
            </p>
          </div>
        )}
      </section>

      {/* Right: Google Maps Grounding Search */}
      <section className="lg:col-span-5 bg-surface border border-hairline rounded-xl p-5 space-y-4">
        <div className="space-y-1">
          <h2 className="font-display text-sm font-semibold text-ink flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-transit" aria-hidden="true" />
            Grounded place lookup
          </h2>
          <p className="text-xs text-ink-muted">
            Ask about nearby transit stops, bike docks, EV chargers, or step-free amenities backed
            by Google Maps data.
          </p>
        </div>

        <form onSubmit={handleGroundSubmit} className="flex gap-2">
          <div className="relative flex-1">
            <Search
              className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={groundQuery}
              onChange={(e) => setGroundQuery(e.target.value)}
              placeholder="e.g., Bus stations near UC Berkeley"
              aria-label="Search nearby places"
              className="w-full h-9 pl-8 pr-3 text-sm bg-canvas border border-hairline rounded-lg text-ink placeholder:text-ink-muted/70"
            />
          </div>
          <button
            type="submit"
            disabled={groundLoading || !groundQuery.trim()}
            className="h-9 px-3.5 text-xs font-medium text-white bg-transit hover:bg-transit-hover rounded-lg transition-colors cursor-pointer shrink-0 disabled:opacity-50"
          >
            {groundLoading ? 'Searching…' : 'Search'}
          </button>
        </form>

        <div className="flex flex-wrap gap-1.5">
          {QUICK_GROUNDING_PROMPTS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => {
                setGroundQuery(q);
                void runGrounding(q);
              }}
              className="px-2.5 py-1 text-[11px] font-medium text-ink-secondary bg-surface-subtle hover:bg-transit-soft hover:text-transit rounded-md transition-colors cursor-pointer text-left"
            >
              {q}
            </button>
          ))}
        </div>

        {groundError && (
          <div className="p-3 rounded-lg bg-crimson-soft text-crimson-text text-xs">
            {groundError}
          </div>
        )}

        {groundLoading && (
          <div className="py-8 flex items-center justify-center gap-2 text-xs text-ink-muted">
            <Loader2 className="w-4 h-4 animate-spin text-transit" />
            Checking live Google Maps results…
          </div>
        )}

        {!groundLoading && groundMarkdown && (
          <div className="space-y-4 pt-2 border-t border-hairline">
            <div className="text-sm text-ink-secondary leading-relaxed space-y-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_strong]:text-ink [&_a]:text-transit [&_a]:underline">
              <ReactMarkdown
                components={{
                  a: ({ href, children }) =>
                    href && isSafeHttpUrl(href) ? (
                      <a href={href} target="_blank" rel="noopener noreferrer">
                        {children}
                      </a>
                    ) : (
                      <span>{children}</span>
                    ),
                }}
              >
                {groundMarkdown}
              </ReactMarkdown>
            </div>

            {groundPlaces.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-ink">Verified places</h3>
                <ul className="divide-y divide-hairline border border-hairline rounded-lg overflow-hidden">
                  {groundPlaces.map((place) => (
                    <li key={place.url} className="p-3 bg-canvas/50 space-y-1">
                      <a
                        href={place.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-transit hover:underline"
                      >
                        <span>{place.name || 'View on Google Maps'}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                      </a>
                      {place.reviewSnippets && place.reviewSnippets.length > 0 && (
                        <p className="text-[11px] text-ink-muted leading-snug">
                          “{place.reviewSnippets[0]}”
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {!groundLoading && !groundMarkdown && !groundError && (
          <div className="py-8 text-center text-xs text-ink-muted border border-dashed border-hairline rounded-lg">
            Ask a question above or pick a quick prompt to surface grounded places and links.
          </div>
        )}
      </section>
    </div>
  );
}
