# Known Limitations & Demo Mode Notes (v1.2.0)

- **Demo Persistence**: All records are stored locally in the browser via IndexedDB (`ntrip_pro_db`). UI preferences and demo persona/session state use `localStorage`. Resetting demo data restores the seed state.
- **Simulated Payments & Auth**: Payments (`PAID_DEMO`), settlements (`PAID_DEMO`), marketing emails (`EMAIL_SIMULATED`), and role/partner switching are strictly demo-mode simulations. Production deployment requires server-side authentication, RBAC enforcement, transactional database locking, and real payment gateways.
- **External NTrip Independence**: `ntripExternalEnabled` defaults to `false`. No mandatory external APIs or paid services are required to run NTrip Pro.
- **Revenue Opportunity Estimates**: Opportunity figures on `/app/revenue-opportunities` are calculated heuristically from unbooked reservations and are explicitly separated from recognized commission revenue.
