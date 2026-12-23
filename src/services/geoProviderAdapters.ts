// ============================================================================
// NTRIP PRO — MEGA RELEASE 07 · SECTIONS 04 & 08
// Geo Provider Adapter Interfaces, OpenStreetMap Tile Config (No Paid Keys),
// Haversine Distance Utility & Distance-Based Travel Buffer Estimator.
// ============================================================================

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface GeoBounds {
  north: number;
  south: number;
  east: number;
  west: number;
}

export interface TileLayerProviderConfig {
  id: string;
  label: string;
  urlTemplate: string;
  attribution: string;
  maxZoom: number;
  requiresApiKey: boolean;
  isDemoDefault: boolean;
}

export interface GeocodingResult {
  query: string;
  point: GeoPoint;
  displayName: string;
  source: 'LOCAL_DEMO_INDEX' | 'EXTERNAL_PROVIDER';
}

export interface GeocodingProvider {
  readonly id: string;
  geocode(query: string): Promise<GeocodingResult | null>;
}

export interface RoutingEstimate {
  distanceKm: number;
  durationMinutes: number;
  mode: 'DRIVE' | 'SCOOTER' | 'WALK';
  source: 'HAVERSINE_DEMO_ESTIMATE' | 'EXTERNAL_ROUTING_API';
}

export interface RoutingProvider {
  readonly id: string;
  estimateRoute(from: GeoPoint, to: GeoPoint, mode?: RoutingEstimate['mode']): Promise<RoutingEstimate>;
}

export interface TileLayerProvider {
  readonly id: string;
  getConfig(): TileLayerProviderConfig;
}

/**
 * Default free OpenStreetMap tile configuration with compliant attribution.
 * Paid map/routing providers can be swapped in later via the adapter interfaces above.
 */
export const DEFAULT_DEMO_OSM_TILE_CONFIG: TileLayerProviderConfig = {
  id: 'osm-standard',
  label: 'OpenStreetMap (Standard)',
  urlTemplate: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
  maxZoom: 19,
  requiresApiKey: false,
  isDemoDefault: true,
};

export const VIETNAM_DESTINATION_COORDS: Record<string, GeoPoint> = {
  'đà lạt': { lat: 11.9404, lng: 108.4583 },
  'da lat': { lat: 11.9404, lng: 108.4583 },
  'nha trang': { lat: 12.2388, lng: 109.1967 },
  'hội an': { lat: 15.8801, lng: 108.338 },
  'hoi an': { lat: 15.8801, lng: 108.338 },
  'đà nẵng': { lat: 16.0544, lng: 108.2022 },
  'da nang': { lat: 16.0544, lng: 108.2022 },
  'phú quốc': { lat: 10.2899, lng: 103.984 },
  'phu quoc': { lat: 10.2899, lng: 103.984 },
  'hà nội': { lat: 21.0285, lng: 105.8542 },
  'hanoi': { lat: 21.0285, lng: 105.8542 },
  'tp. hồ chí minh': { lat: 10.8231, lng: 106.6297 },
  'ho chi minh': { lat: 10.8231, lng: 106.6297 },
  'huế': { lat: 16.4637, lng: 107.5909 },
  'hue': { lat: 16.4637, lng: 107.5909 },
  'sa pa': { lat: 22.3364, lng: 103.8438 },
  'sapa': { lat: 22.3364, lng: 103.8438 },
  'hạ long': { lat: 20.9599, lng: 107.0425 },
  'ha long': { lat: 20.9599, lng: 107.0425 },
};

export const DEMO_DEFAULT_MAP_CENTER: GeoPoint = { lat: 13.7, lng: 108.1 };
export const DEMO_DEFAULT_TRAVEL_BUFFER_MINUTES = 25;

/**
 * Computes great-circle distance in kilometers using the Haversine formula.
 */
export function calculateHaversineKm(a: GeoPoint, b: GeoPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return Number((2 * R * Math.asin(Math.min(1, Math.sqrt(h)))).toFixed(2));
}

export function isPointWithinBounds(point: GeoPoint, bounds: GeoBounds): boolean {
  return (
    point.lat <= bounds.north &&
    point.lat >= bounds.south &&
    point.lng <= bounds.east &&
    point.lng >= bounds.west
  );
}

/**
 * Estimates inter-supplier transfer buffer in minutes.
 * Uses distance-based Haversine DEMO estimation when coordinates are present,
 * respects explicit custom override, and falls back to DEMO_DEFAULT_TRAVEL_BUFFER_MINUTES (25m)
 * when coordinates are absent.
 */
export function estimateTravelBufferMinutes(params: {
  fromCoords?: GeoPoint;
  toCoords?: GeoPoint;
  customMinutes?: number;
  fallbackMinutes?: number;
  mode?: 'DRIVE' | 'SCOOTER' | 'WALK';
}): {
  minutes: number;
  distanceKm?: number;
  basis: 'CUSTOM_OVERRIDE' | 'DISTANCE_ESTIMATE' | 'DEFAULT_FALLBACK';
} {
  if (typeof params.customMinutes === 'number' && Number.isFinite(params.customMinutes) && params.customMinutes >= 0) {
    return {
      minutes: Math.round(params.customMinutes),
      basis: 'CUSTOM_OVERRIDE',
    };
  }

  if (params.fromCoords && params.toCoords) {
    const distanceKm = calculateHaversineKm(params.fromCoords, params.toCoords);
    // Apply urban winding factor (1.35x) and mode speed assumption
    const roadKm = distanceKm * 1.35;
    const speedKmh = params.mode === 'WALK' ? 4.5 : params.mode === 'SCOOTER' ? 22 : 28;
    const rawMinutes = (roadKm / speedKmh) * 60 + 8; // 8m pickup/parking cushion
    const clamped = Math.max(15, Math.min(90, Math.ceil(rawMinutes / 5) * 5));
    return {
      minutes: clamped,
      distanceKm,
      basis: 'DISTANCE_ESTIMATE',
    };
  }

  return {
    minutes: params.fallbackMinutes ?? DEMO_DEFAULT_TRAVEL_BUFFER_MINUTES,
    basis: 'DEFAULT_FALLBACK',
  };
}

export const defaultDemoTileLayerProvider: TileLayerProvider = {
  id: 'osm-demo-tile',
  getConfig: () => DEFAULT_DEMO_OSM_TILE_CONFIG,
};

export const defaultDemoGeocodingProvider: GeocodingProvider = {
  id: 'local-vietnam-index',
  async geocode(query: string): Promise<GeocodingResult | null> {
    const normalized = query.trim().toLowerCase();
    for (const [key, point] of Object.entries(VIETNAM_DESTINATION_COORDS)) {
      if (normalized.includes(key)) {
        return {
          query,
          point,
          displayName: `${key.toUpperCase()}, Vietnam (DEMO index)`,
          source: 'LOCAL_DEMO_INDEX',
        };
      }
    }
    return null;
  },
};

export const defaultDemoRoutingProvider: RoutingProvider = {
  id: 'haversine-demo-router',
  async estimateRoute(from: GeoPoint, to: GeoPoint, mode: RoutingEstimate['mode'] = 'DRIVE'): Promise<RoutingEstimate> {
    const est = estimateTravelBufferMinutes({ fromCoords: from, toCoords: to, mode });
    return {
      distanceKm: est.distanceKm ?? 0,
      durationMinutes: est.minutes,
      mode,
      source: 'HAVERSINE_DEMO_ESTIMATE',
    };
  },
};
