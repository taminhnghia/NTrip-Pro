# Universal Transaction Engine V3

- **File**: `src/services/universalTransactionEngineV3.ts`
- **Status**: Implemented & unit-tested (local DEMO orchestration)

## 15 Canonical Item Adapters

| Item Type | Adapter Key | Requires Schedule | Hold TTL |
|---|---|---|---|
| `PHYSICAL_PRODUCT` | `ADAPTER_RETAIL_PRODUCT` | No | 30m |
| `FOOD_BEVERAGE` | `ADAPTER_FNB_ORDER` | No | 15m |
| `SCHEDULED_SERVICE` | `ADAPTER_SCHEDULED_SERVICE` | Yes | 15m |
| `RESTAURANT_TABLE` | `ADAPTER_TABLE_RESERVATION` | Yes | 15m |
| `ACCOMMODATION` | `ADAPTER_PMS_ACCOMMODATION` | Yes | 30m |
| `VEHICLE_RENTAL` | `ADAPTER_MOBILITY_VEHICLE` | Yes | 20m |
| `EQUIPMENT_RENTAL` | `ADAPTER_EQUIPMENT_RENTAL` | Yes | 20m |
| `TOUR` | `ADAPTER_TOUR_DEPARTURE` | Yes | 20m |
| `TICKET` | `ADAPTER_ATTRACTION_TICKET` | No | 15m |
| `WORKSHOP` | `ADAPTER_WORKSHOP_SESSION` | Yes | 15m |
| `SPORTS_COURT` | `ADAPTER_SPORTS_COURT` | Yes | 15m |
| `EVENT_BOOKING` | `ADAPTER_EVENT_HALL` | Yes | 60m |
| `MEMBERSHIP` | `ADAPTER_MEMBERSHIP_PLAN` | No | 30m |
| `SERVICE_PACKAGE` | `ADAPTER_SERVICE_PACKAGE` | No | 30m |
| `GIFT_VOUCHER` | `ADAPTER_GIFT_VOUCHER` | No | 30m |

## Lifecycle States & Honesty Guarantees
- States: `DRAFT`, `QUOTED`, `HELD`, `PENDING_CONFIRMATION`, `CONFIRMED`, `PARTIALLY_CONFIRMED`, `REJECTED`, `EXPIRED`, `FULFILLED`, `CANCELLED`, `REFUND_PENDING`, `REFUNDED`.
- `atomicAcrossSuppliers = false`: Multi-venue checkout splits items into independent per-supplier child orders. One venue rejecting fulfillment does not silently overwrite or fabricate success at another venue.
- Confirmed `SCHEDULED_SERVICE` lines create real linked `MultiServiceBooking` records after overlap revalidation.
- Legitimate retries with an identical `idempotencyKey` return the existing committed transaction (`idempotentReplay: true`) instead of throwing or duplicating records.
- Zero-trust pricing recalculates all catalog prices, variants, addons, surcharges, vouchers, taxes, and deposits through `src/services/pricingValidationV3.ts`.
