# NAVI PRO INTELLIGENCE V4 (MEGA RELEASE 07)

## Architecture (`src/services/naviProV4Service.ts`)
- **Engine:** `RULE_BASED_LOCAL` (strictly deterministic, zero LLM/AI API calls).
- **External AI Flag:** `externalAiEnabled: false` explicitly exposed in report and every insight item.
- **Data Grounding:** Reads strictly from persisted IndexedDB `MultiServiceDatabase` records (venues, services, business units, resources, bookings, V3 orders, package wallets, canonical ledger).
- **UI Integration:** Rendered live on `src/pages/NaviProPage.tsx` with grounded record counts and source labels.

## Insight Categories
1. `DISCOVERY` — parallel-eligible services and live catalog price range.
2. `BUNDLE` — top package savings percentage vs retail value.
3. `IDLE_CAPACITY` — active resources with zero booked segments.
4. `BOTTLENECK` — waiting walk-in queue and expired holds.
5. `POPULAR_SERVICE` — demand ranking from real order lines & bookings.
6. `RETENTION` — package wallets approaching renewal (`<= 2` sessions remaining).
7. `RECONCILIATION` — Financial Ledger V3 balance/variance verification.
8. `CROSS_SELL` — multi-unit venues eligible for combined itineraries and affiliate summary.
