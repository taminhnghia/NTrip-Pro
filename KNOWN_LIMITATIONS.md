# Known Limitations — NTrip Pro v1.3.2 (DEMO Mode)

NTrip Pro v1.3.2 is an interactive, client-side **DEMO** application persisted in browser IndexedDB + `localStorage`. It is **not** connected to live production infrastructure.

- **Local Persistence Only**: All bookings, holds, enrollments, reservations, and catalog edits persist only in the current browser profile. There is no multi-user backend database or real-time concurrency locking across devices.
- **No Real Payment Gateway**: Checkout simulates order confirmation locally; no cards, bank transfers, or e-wallets are charged.
- **No External Maps / Routing**: Nearby discovery computes straight-line Haversine distance from illustrative demo coordinates (plus optional opt-in browser GPS). Driving directions and live map tiles are not connected.
- **No Real Photography / Reviews**: Images are locally generated SVG artworks (`SafeImage` + `mediaRegistry.ts`). Product reviews shown on `ProductDetailPage` are explicitly badged as **demo sample data**.
- **Demo Authentication & Roles**: Persona switching and role guards are enforced client-side for demonstration only; there is no server-side session token or OAuth provider.
- **Semantic Search**: `semanticDiscoveryService.ts` uses deterministic rule-based keyword/budget/guest parsing without an external LLM or vector database.
- **FULL Mode Extra Sports Units**: In `FULL` scale mode (`500` venues / `1,000` units / `5,000` products), `37` topped-up extra `SPORTS` units have no synthetic court resources attached; `auditDemoDataQuality` flags these transparently.
- **No External NTrip API Sync**: Completely decoupled from any external NTrip service.
