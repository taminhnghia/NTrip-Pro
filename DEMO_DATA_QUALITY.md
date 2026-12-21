# Demo Data Quality — NTrip Pro v1.3.2

Verified via `applyV132Migration()` + `auditDemoDataQuality()` (`src/services/dataQualityService.ts`):

| Dataset Mode | Venues | Service Units | Products | Workshop Sessions | Empty Catalogs | Missing Photo | Missing Price | Unassigned Staff | Missing Workshop Session |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `LIGHT` | 45 | 67 | 937 | 49 | 0 | 0 | 0 | 0 | 0 |
| `STANDARD` | 45 | 67 | 937 | 49 | 0 | 0 | 0 | 0 | 0 |
| `FULL` | 500 | 1,000 | 5,000 | 49 | 37 (extra `SPORTS` units) | 0 | 0 | — | — |

## Highlights
- Added 4 specialized showcase venues: **Levain Artisan Bakery**, **Lumiere Photo Studio**, **Vital Yoga & Pilates Hub**, **Aurora Event Garden**.
- Added **4 distinct coffee service units inside one resort** (`venue-azure-nha-trang`: lobby, rooftop, garden, beach coffee) to exercise multi-unit discovery drawers.
- Repaired all previously empty active demo catalogs in `STANDARD` (`FARM`, `STAY`, `CAMPING`, `EVENT_SPACE`, `PHOTOGRAPHY`, `MOTORBIKE`, `COFFEE`, `RESTAURANT`, `SPA`, `SALON`, `WORKSHOP`, `RETAIL`, `SPORTS`).
- `LIGHT` currently matches `STANDARD` counts after v1.3.2 non-destructive migration; `FULL` deterministically expands to exact `500` venues / `1,000` units / `5,000` products.
- Note: In `FULL`, the extra top-up `SPORTS` units generated solely for scale testing do not attach synthetic court resources, yielding `37` `EMPTY_CATALOG` warnings reported honestly by `ShowcaseCenterPage`.
