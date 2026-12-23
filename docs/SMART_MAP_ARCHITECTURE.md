# SMART MAP & GEO DISCOVERY ARCHITECTURE (MEGA RELEASE 07)

## Provider Strategy (Zero Paid Keys)
- **Map Renderer:** **Leaflet** (`leaflet` + `@types/leaflet`)
- **Tile Source:** Standard **OpenStreetMap** tiles (`https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`) with compliant `© OpenStreetMap contributors` attribution.
- **API Keys Required:** None (`requiresApiKey: false`).

## Adapter Interfaces (`src/services/geoProviderAdapters.ts`)
- `TileLayerProvider` — returns tile URL template, attribution, and zoom limits (`DEFAULT_DEMO_OSM_TILE_CONFIG`).
- `GeocodingProvider` — resolves destination text queries (`defaultDemoGeocodingProvider` uses local Vietnam city index).
- `RoutingProvider` — computes distance and estimated duration (`defaultDemoRoutingProvider` uses Haversine distance with urban winding factor).
- Future commercial providers (Google Maps, Mapbox, OSRM, OpenRouteService) can replace these adapters without touching UI components.

## UI Capabilities (`src/components/marketplace/SmartDiscoveryMap.tsx`)
- Wired directly into `SearchCatalogPage.tsx` (`viewMode === 'MAP'`, route `/:locale/map`).
- Pure TypeScript zoom-aware marker clustering.
- Category-colored price pins & selected listing preview card with navigation link.
- Bidirectional map ↔ list synchronization (`selectedListingId`).
- "Search area" bounds filter (`isPointWithinBounds`).
- Explicit-permission `navigator.geolocation` button showing estimated straight-line distances (`~km est.`).
- Mobile full-screen toggle.
- Loading indicator and graceful offline/blocked tile error banner (markers remain interactive).
- Explicit fictional-demo coordinates notice.
