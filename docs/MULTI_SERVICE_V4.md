# MULTI-SERVICE EXPERIENCE V4 (MEGA RELEASE 07)

## Reused & Extended Architecture
- **Smart Visit Engine:** `src/services/operationsAndVisitServiceV6.ts` (`buildSmartVisitPlansV3`).
- **UI Builder:** `src/pages/mega/MultiServiceBuilderPage.tsx`.
- **Resource Calendar:** `src/services/universalResourceCalendar.ts` (sweep-line peak concurrent usage).
- **Preparation Tasks:** `src/pages/mega/OperationsCommandCenterPage.tsx` now persists `preparationTaskOverrides` in IndexedDB (`release05.preparationTaskOverrides`), surviving page reloads.

## Dynamic Inter-Supplier Travel Buffer Upgrade (Section 08)
`orchestrateMultiSupplierItinerary` now supports optional `coordinates` and `customTravelMinutes` on each `MultiSupplierItineraryItem`, delegating to `estimateTravelBufferMinutes` in `src/services/geoProviderAdapters.ts`:
- `CUSTOM_OVERRIDE`: Respects user-configured transfer minutes.
- `DISTANCE_ESTIMATE`: Haversine great-circle distance × `1.35` urban winding factor, mode-aware speed (`WALK`, `SCOOTER`, `DRIVE`), rounded to 5-minute increments and clamped to `15–90` min.
- `DEFAULT_FALLBACK`: Retains `25` minutes when coordinates are omitted (preserving Release 06 compatibility).
