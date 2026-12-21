# Partner Data Isolation (v1.2.0)

Centralized in `src/services/authorizationService.ts`:
- `getVisiblePartnerOrders(actor, orders, distributionOffers)` returns only `ASSIGNED`, `ACTIVE_OFFER`, `HISTORICAL`, or `ADMIN` rows.
- `getVisiblePartnerRfqs(actor, rfqs)` exposes only RFQs where the partner is explicitly invited.
- `getVisiblePartnerQuotations(actor, quotes)` blocks competing suppliers' private quotes.
- `PartnerInboxPage` never exposes unrelated `WAITING` orders and never silently falls back to `partners[0]`.
- Demo partner switching is explicitly gated by `APP_CONFIG.mode === 'DEMO'`.
