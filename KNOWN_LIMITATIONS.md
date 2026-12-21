# Known Limitations — NTrip Pro v1.3.2 (DEMO Mode)

NTrip Pro v1.3.2 is an interactive, client-side **DEMO** application persisted in browser IndexedDB + `localStorage`. It is **not** connected to live production infrastructure.

- **Local Persistence Only**: All bookings, holds, enrollments, reservations, and catalog edits persist only in the current browser profile. There is no multi-user backend database or real-time concurrency locking across devices.
- **No Real Payment Gateway**: Checkout simulates order confirmation locally; no cards, bank transfers, or e-wallets are charged.
- **No External Maps / Routing**: Nearby discovery computes straight-line Haversine distance from illustrative demo coordinates (plus optional opt-in browser GPS). Driving directions and live map tiles are not connected.
- **Bundled Demo Photography & Reviews**: Uses 12 bundled local JPEG photographs across Stays, Tours, Vehicles, Coffee, Restaurants/Dining, Food/Seafood, Spa/Wellness, and Artisan Workshops (categories without dedicated photos yet such as Sports courts and Karaoke use crisp category SVG graphics). Due to the demo asset bundle size, multiple listings within the same category can reuse images from that category's photo pool. Product reviews shown on `ProductDetailPage` are explicitly badged as **demo sample data**.
- **Demo Authentication & Roles**: Persona switching and role guards are enforced client-side for demonstration only; there is no server-side session token or OAuth provider.
- **Semantic Search**: `semanticDiscoveryService.ts` uses deterministic rule-based keyword/budget/guest parsing without an external LLM or vector database.
- **FULL Mode Scale Density**: In `FULL` scale mode (`500` venues / `1,000` units / `5,000` products), all units now have valid catalogs, supporting courts/staff/sessions, and `0` empty catalogs; `432` `BELOW_TARGET_CATALOG` notices remain because `5,000` products spread across `1,000` units average ~5 items per generated scale unit.
- **No External NTrip API Sync**: Completely decoupled from any external NTrip service.
