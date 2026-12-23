import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Crosshair,
  Maximize2,
  Minimize2,
  RefreshCw,
  AlertTriangle,
  MapPin,
  ArrowRight,
  Loader2,
} from 'lucide-react';
import type { MarketplaceListing, MarketplaceCategory } from '../../types/marketplace';
import {
  DEFAULT_DEMO_OSM_TILE_CONFIG,
  DEMO_DEFAULT_MAP_CENTER,
  calculateHaversineKm,
  type GeoBounds,
  type GeoPoint,
} from '../../services/geoProviderAdapters';

interface SmartDiscoveryMapProps {
  listings: MarketplaceListing[];
  selectedListingId: string | null;
  onSelectListing: (id: string | null) => void;
  onSearchVisibleArea?: (bounds: GeoBounds) => void;
  getListingHref: (listing: MarketplaceListing) => string;
  userLocation?: GeoPoint | null;
  onUserLocationChange?: (point: GeoPoint | null) => void;
}

const CATEGORY_PIN_COLOR: Record<MarketplaceCategory, string> = {
  STAY: '#0066FF',
  TOUR: '#00B8A9',
  MOTORBIKE: '#FF681F',
  CAR: '#EA580C',
  TRANSFER: '#7C3AED',
  TICKET: '#DB2777',
  EXPERIENCE: '#0D9488',
  RESTAURANT: '#DC2626',
  COFFEE: '#92400E',
  SPA: '#059669',
  PACKAGE: '#4F46E5',
  SHOPPING: '#D97706',
};

interface ClusterBucket {
  id: string;
  center: GeoPoint;
  items: MarketplaceListing[];
}

function clusterListings(listings: MarketplaceListing[], zoom: number): ClusterBucket[] {
  if (zoom >= 13 || listings.length <= 12) {
    return listings.map((l) => ({
      id: l.id,
      center: { lat: l.latitude, lng: l.longitude },
      items: [l],
    }));
  }
  const cellSize = zoom <= 6 ? 1.8 : zoom <= 8 ? 0.7 : zoom <= 10 ? 0.25 : 0.08;
  const buckets = new Map<string, MarketplaceListing[]>();
  for (const item of listings) {
    if (!Number.isFinite(item.latitude) || !Number.isFinite(item.longitude)) continue;
    const key = `${Math.floor(item.latitude / cellSize)}:${Math.floor(item.longitude / cellSize)}`;
    const arr = buckets.get(key) ?? [];
    arr.push(item);
    buckets.set(key, arr);
  }
  return Array.from(buckets.entries()).map(([key, items]) => {
    const avgLat = items.reduce((s, i) => s + i.latitude, 0) / items.length;
    const avgLng = items.reduce((s, i) => s + i.longitude, 0) / items.length;
    return { id: `cluster-${key}`, center: { lat: avgLat, lng: avgLng }, items };
  });
}

export function SmartDiscoveryMap({
  listings,
  selectedListingId,
  onSelectListing,
  onSearchVisibleArea,
  getListingHref,
  userLocation = null,
  onUserLocationChange,
}: SmartDiscoveryMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const userMarkerRef = useRef<L.CircleMarker | null>(null);
  const hasFittedRef = useRef(false);

  const [zoom, setZoom] = useState(6);
  const [tilesLoading, setTilesLoading] = useState(true);
  const [tileError, setTileError] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [geoStatus, setGeoStatus] = useState<string | null>(null);

  const validListings = useMemo(
    () => listings.filter((l) => Number.isFinite(l.latitude) && Number.isFinite(l.longitude)),
    [listings]
  );

  const selectedListing = useMemo(
    () => validListings.find((l) => l.id === selectedListingId) ?? null,
    [validListings, selectedListingId]
  );

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [DEMO_DEFAULT_MAP_CENTER.lat, DEMO_DEFAULT_MAP_CENTER.lng],
      zoom: 6,
      zoomControl: true,
      attributionControl: true,
    });

    const tiles = L.tileLayer(DEFAULT_DEMO_OSM_TILE_CONFIG.urlTemplate, {
      attribution: DEFAULT_DEMO_OSM_TILE_CONFIG.attribution,
      maxZoom: DEFAULT_DEMO_OSM_TILE_CONFIG.maxZoom,
    });

    let loadedCount = 0;
    let errorCount = 0;
    tiles.on('loading', () => setTilesLoading(true));
    tiles.on('tileload', () => {
      loadedCount += 1;
      setTilesLoading(false);
      setTileError(false);
    });
    tiles.on('tileerror', () => {
      errorCount += 1;
      if (loadedCount === 0 && errorCount >= 2) {
        setTilesLoading(false);
        setTileError(true);
      }
    });
    tiles.on('load', () => setTilesLoading(false));
    tiles.addTo(map);

    const layerGroup = L.layerGroup().addTo(map);
    map.on('zoomend', () => setZoom(map.getZoom()));

    mapRef.current = map;
    markersLayerRef.current = layerGroup;

    // Fallback timeout if tiles are blocked offline
    const timer = window.setTimeout(() => setTilesLoading(false), 3500);

    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
      userMarkerRef.current = null;
    };
  }, []);

  // Resize Leaflet when fullscreen toggled
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const t = window.setTimeout(() => map.invalidateSize(), 120);
    return () => window.clearTimeout(t);
  }, [isFullscreen]);

  // Fit bounds when initial listing set arrives
  useEffect(() => {
    const map = mapRef.current;
    if (!map || validListings.length === 0 || hasFittedRef.current) return;
    const bounds = L.latLngBounds(validListings.map((l) => [l.latitude, l.longitude] as [number, number]));
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 12 });
      hasFittedRef.current = true;
    }
  }, [validListings]);

  // Render clustered category markers
  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const clusters = clusterListings(validListings, zoom);

    for (const bucket of clusters) {
      if (bucket.items.length > 1) {
        const icon = L.divIcon({
          className: 'nt-map-cluster',
          html: `<div style="width:36px;height:36px;border-radius:9999px;background:#10233F;color:#fff;border:2px solid #fff;box-shadow:0 4px 12px rgba(16,35,63,.28);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;">${bucket.items.length}</div>`,
          iconSize: [36, 36],
          iconAnchor: [18, 18],
        });
        const marker = L.marker([bucket.center.lat, bucket.center.lng], { icon });
        marker.on('click', () => {
          const b = L.latLngBounds(bucket.items.map((i) => [i.latitude, i.longitude] as [number, number]));
          map.fitBounds(b, { padding: [44, 44], maxZoom: Math.min(15, map.getZoom() + 2) });
        });
        marker.addTo(layer);
      } else {
        const item = bucket.items[0];
        const isSelected = item.id === selectedListingId;
        const color = CATEGORY_PIN_COLOR[item.category] ?? '#0066FF';
        const priceShort =
          item.priceVnd >= 1_000_000
            ? `${(item.priceVnd / 1_000_000).toFixed(1)}M`
            : `${Math.round(item.priceVnd / 1000)}k`;

        const icon = L.divIcon({
          className: 'nt-map-pin',
          html: `<div style="padding:3px 8px;border-radius:9999px;background:${isSelected ? '#10233F' : color};color:#fff;border:2px solid #fff;box-shadow:0 3px 10px rgba(15,23,42,.28);font-size:11px;font-weight:700;white-space:nowrap;transform:${isSelected ? 'scale(1.12)' : 'scale(1)'};">${priceShort}</div>`,
          iconSize: [48, 24],
          iconAnchor: [24, 12],
        });
        const marker = L.marker([item.latitude, item.longitude], { icon });
        marker.on('click', () => {
          onSelectListing(item.id);
        });
        marker.addTo(layer);
      }
    }
  }, [validListings, zoom, selectedListingId, onSelectListing]);

  // Pan to selected listing when chosen from list
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedListing) return;
    map.panTo([selectedListing.latitude, selectedListing.longitude], { animate: true });
  }, [selectedListing]);

  // Render user location marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (userMarkerRef.current) {
      userMarkerRef.current.remove();
      userMarkerRef.current = null;
    }
    if (userLocation) {
      userMarkerRef.current = L.circleMarker([userLocation.lat, userLocation.lng], {
        radius: 8,
        fillColor: '#0066FF',
        color: '#ffffff',
        weight: 2,
        opacity: 1,
        fillOpacity: 0.9,
      })
        .bindTooltip('Your location')
        .addTo(map);
    }
  }, [userLocation]);

  const handleRequestGeolocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoStatus('Geolocation unavailable in this browser.');
      return;
    }
    setGeoStatus('Requesting location permission...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const pt: GeoPoint = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        onUserLocationChange?.(pt);
        mapRef.current?.setView([pt.lat, pt.lng], 12);
        setGeoStatus('Location updated (estimated straight-line distances).');
      },
      () => {
        setGeoStatus('Permission denied — browse listings by region or search manually.');
      },
      { timeout: 6000 }
    );
  };

  const handleSearchArea = () => {
    const map = mapRef.current;
    if (!map || !onSearchVisibleArea) return;
    const b = map.getBounds();
    onSearchVisibleArea({
      north: b.getNorth(),
      south: b.getSouth(),
      east: b.getEast(),
      west: b.getWest(),
    });
  };

  const distanceLabel =
    selectedListing && userLocation
      ? `~${calculateHaversineKm(userLocation, {
          lat: selectedListing.latitude,
          lng: selectedListing.longitude,
        })} km est.`
      : null;

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 bg-slate-950/90 flex flex-col'
          : 'relative rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-100 dark:bg-slate-900 min-h-[460px] flex flex-col'
      }
    >
      {/* Map Controls Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-white/95 dark:bg-slate-900/95 border-b border-slate-200 dark:border-slate-800 z-[401]">
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
          <MapPin className="w-3.5 h-3.5 text-[#0066FF]" />
          <span className="tabular-nums">{validListings.length} pins</span>
          <span className="text-slate-300 dark:text-slate-700">|</span>
          <span>OpenStreetMap · Demo Data</span>
        </div>
        <div className="flex items-center gap-1.5">
          {onSearchVisibleArea && (
            <button
              type="button"
              onClick={handleSearchArea}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0066FF] text-white text-[11px] font-semibold hover:bg-blue-700 transition-colors"
            >
              <RefreshCw className="w-3 h-3" /> Search area
            </button>
          )}
          <button
            type="button"
            onClick={handleRequestGeolocation}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-semibold hover:border-[#0066FF] transition-colors"
            title="Use my location (explicit permission)"
          >
            <Crosshair className="w-3 h-3" /> Near me
          </button>
          <button
            type="button"
            onClick={() => setIsFullscreen((v) => !v)}
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-semibold hover:border-[#0066FF] transition-colors"
            aria-label={isFullscreen ? 'Exit full screen map' : 'Open full screen map'}
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Geolocation Notice */}
      {geoStatus && (
        <div className="px-3 py-1.5 bg-blue-50 dark:bg-blue-950/50 text-[11px] text-[#0066FF] dark:text-blue-200 border-b border-blue-100 dark:border-blue-900 z-[401]">
          {geoStatus}
        </div>
      )}

      {/* Map Canvas */}
      <div className="relative flex-1 min-h-[400px]">
        <div ref={containerRef} className="absolute inset-0 w-full h-full z-0" />

        {tilesLoading && (
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-[400] flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 text-xs shadow-sm">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0066FF]" />
            Loading map tiles...
          </div>
        )}

        {tileError && (
          <div className="absolute top-3 left-3 right-3 sm:right-auto z-[400] flex items-start gap-2 px-3 py-2 rounded-xl bg-amber-50/95 dark:bg-amber-950/95 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200 max-w-sm shadow-sm">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Map tiles unavailable offline or blocked. Markers remain interactive with fictional demo coordinates.
            </span>
          </div>
        )}

        {/* Selected Listing Preview Card */}
        {selectedListing && (
          <div className="absolute bottom-3 left-3 right-3 sm:right-auto sm:w-80 z-[401] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl p-3 flex gap-3">
            <img
              src={selectedListing.imageUrl}
              alt={selectedListing.title}
              referrerPolicy="no-referrer"
              className="w-20 h-20 rounded-lg object-cover shrink-0 bg-slate-100"
            />
            <div className="min-w-0 flex-1 flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="text-xs font-bold line-clamp-2">{selectedListing.title}</div>
                  <button
                    type="button"
                    onClick={() => onSelectListing(null)}
                    className="text-slate-400 hover:text-slate-700 text-xs leading-none"
                    aria-label="Close preview"
                  >
                    &times;
                  </button>
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {selectedListing.city}
                  {distanceLabel ? ` · ${distanceLabel}` : ''}
                </div>
              </div>
              <div className="flex items-center justify-between mt-2">
                <span className="text-xs font-bold text-[#0066FF] tabular-nums">
                  {selectedListing.priceVnd.toLocaleString('vi-VN')}₫
                </span>
                <a
                  href={getListingHref(selectedListing)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#10233F] dark:text-white hover:text-[#0066FF]"
                >
                  Open <ArrowRight className="w-3 h-3" />
                </a>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
