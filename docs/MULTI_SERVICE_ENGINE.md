# NTrip Pro — Multi-Service Engine Architecture

**Version:** `1.8.0` (frozen until acceptance sign-off)  
**Environment Default:** `DEMO` (local IndexedDB repository)  

## Hierarchy Model
`Organization → Company → Branch → Venue → Business Unit → Service Category → Service → Variant → Resource Requirements`

## Core Capabilities Implemented
- **Multi-unit venues**: `msv-lotus` (*Serene Lotus Beauty & Wellness Center*, 9 business units) and `msv-hotel` (*NTrip Coastal Hotel, Dining & Event Complex*, 3 business units).
- **19 Industry Templates** (`INDUSTRY_TEMPLATES_19` in `src/data/seeds/multiServiceSeed.ts`), supporting multiple active templates per venue.
- **Universal Service Catalog** (`src/types/multiService.ts`): min/standard/max durations, prep/clean buffers, variants, add-ons, staff qualification counts, room types, beds, shared equipment, consumable recipes, commission rules (fixed/percent), and policies.
- **Independent Child Items**: Each `MultiServiceBooking` owns independent `ServiceBookingItem` records, participant assignments, retail add-ons, and a `VisitSession` event log. Cancelling one item never automatically cancels the parent booking.
- **Source Files**:
  - `src/types/multiService.ts`
  - `src/data/seeds/multiServiceSeed.ts`
  - `src/stores/useMultiServiceStore.ts`
  - `src/pages/mega/MultiServiceBuilderPage.tsx`
  - `src/pages/mega/MultiServiceOpsPage.tsx`
