# Production Readiness Checklist — NTrip Pro v1.3.2

Before launching NTrip Pro for real customers or partners, complete the following items (none of these are enabled in the current DEMO build):

- [ ] Provision authoritative backend database (PostgreSQL / Firestore) with ACID transactions and row-level security for holds, enrollments, table reservations, and partner isolation.
- [ ] Replace client-side demo persona switching with server-verified authentication, RBAC, and audit logging.
- [ ] Move hold expiry sweeps (`WorkshopSessionHold`, `ResourceAllocation`) to scheduled server jobs with idempotent release.
- [ ] Integrate real payment gateway webhooks (VNPay / Stripe / MoMo) with server-verified confirmation and refund reconciliation.
- [ ] Replace local SVG artworks with verified licensed partner photography stored on a CDN.
- [ ] Remove all demo sample reviews and collect only verified post-booking customer reviews.
- [ ] Connect real geocoding/maps provider if routing, travel time, or interactive pins are required.
- [ ] Replace `FULL` scale synthetic generator with clean production onboarding imports.
- [ ] Configure real transactional email/SMS/push notifications, monitoring, backups, and security penetration testing.
- [ ] Review legal terms, privacy policy, tax/e-invoice compliance, and refund policies for each supported market.
