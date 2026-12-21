# Demo Data Quality — NTrip Pro v1.3.2

Verified via `applyV132Migration()` + `auditDemoDataQuality()` (`src/services/dataQualityService.ts`):

| Dataset Mode | Venues | Active Units | Active Products | Workshop Sessions | Shared Resources | Empty Catalogs | Below Target | Missing Photo | Missing Price | Unassigned Staff | Missing Workshop Session | Broken Listing Refs | Incomplete Translations |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `LIGHT` | 17 | 36 | 488 | 13 | 34 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `STANDARD` | 45 | 67 | 937 | 49 | 72 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `FULL` | 500 | 1,000 | 5,000 | 121 | 432 | 0 | 432 | 0 | 0 | 0 | 0 | 0 | 0 |

## Highlights
- Added 4 specialized showcase venues: **Levain Artisan Bakery**, **Lumière Concept & Photo Studio**, **Vital Yoga, Pilates & Gym**, **Aurora Event & Wedding Garden**.
- Added **4 distinct coffee service units inside one resort** (`venue-azure-nha-trang`: lobby, rooftop, garden, beach coffee) to exercise multi-unit discovery drawers.
- Strictly differentiated dataset modes: `LIGHT` (`17` / `36` / `488`) < `STANDARD` (`45` / `67` / `937`) < `FULL` (`500` / `1,000` / `5,000`), with **zero empty catalogs, zero missing photos, zero missing prices, zero unassigned staff, zero missing workshop sessions, and zero broken listing references across all three modes**.
- Repaired `FULL` mode unit pool duplication and attached supporting courts (`SPORTS`), venue-scoped staff (`SPA`/`SALON`), and open sessions (`WORKSHOP`) to every generated scale unit, prioritizing empty units first during product top-up.
- Note: In `FULL`, the `432` `BELOW_TARGET_CATALOG` notices reflect scale-test units averaging ~5 products each to hit the exact `5,000`-product performance target rather than 20–30 items per extra unit.
