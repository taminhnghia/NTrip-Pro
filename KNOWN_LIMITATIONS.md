# Known Limitations & Production Requirements (DEMO Mode)

- **Local Persistence**: DEMO mode runs entirely in browser memory + IndexedDB via `LocalDemoMobilityRepository`. It does not synchronize across devices or multiple browser sessions.
- **Payments & Escrow**: All payments, room charges, deposits, refunds, and settlements are simulated locally without a live payment gateway.
- **Security**: Role scoping is enforced client-side for demonstration. Production deployments must replace `MobilityRepository` with an authenticated server-side API + relational database with row-level tenant isolation, real payment webhooks, signed legal rental agreements, and object storage for inspection photos.
- **Notifications**: Alerts use in-app toasts; SMS/Email/Zalo notifications require external providers in production.
