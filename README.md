# NTrip Pro v1.0.0

**Quản lý thông minh. Tối ưu vận hành.** | *Manage Smarter. Grow Better.*

NTrip Pro is an independent hospitality management platform and Property Management System (PMS) SaaS for hotels, boutique hotels, resorts, villas, homestays, hostels, serviced apartments, and multi-property operators across Vietnam and Southeast Asia.

## Quick Start (DEMO Mode)

No paid APIs, cloud credentials, or external databases are required.

```bash
npm install
npm run dev
```

Default mode: `DEMO` (persisted locally via IndexedDB, UI preferences in `localStorage`).

## Scripts

- `npm run dev` — Start development server on port 3000
- `npm run build` — Build production bundle
- `npm run lint` — TypeScript type checking (`tsc --noEmit`)
- `npm run check:i18n` — Verify 4-language translation key parity (`vi`, `en`, `zh`, `ja`)
- `npm run test:run` — Run automated Vitest domain tests

## Demo Accounts

- Company Owner: `owner@ntrip-demo.vn` (full access)
- Property Manager: `manager@ntrip-demo.vn`
- Receptionist: `reception@ntrip-demo.vn`
- Housekeeping Staff: `housekeeping@ntrip-demo.vn`
- Accountant: `accountant@ntrip-demo.vn`
- Property Owner: `propowner@ntrip-demo.vn` (scoped strictly to assigned property `prop-02`)

See `DEMO_ACCOUNTS.md`, `ARCHITECTURE.md`, `NTRIP_API_CONTRACT.md`, `KPI_DEFINITIONS.md`, `KNOWN_LIMITATIONS.md`, and `PRODUCTION_CHECKLIST.md`.
