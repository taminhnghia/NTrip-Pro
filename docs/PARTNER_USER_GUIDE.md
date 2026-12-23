# Partner User Guide

NTrip Pro supports multi-industry partners (stays, tours, restaurants, coffee, spa, salons, workshops, sports, vehicles, and shops).

## Getting Started

1. Register or sign in at `/:locale/login` (available in `/vi`, `/en`, `/zh`, `/ja`).
2. Complete business profile, branches, venues, and service catalog under `/:locale/app/venues` and `/:locale/app/catalog`.
3. Configure storefront branding and QR menus via `/:locale/app/website` and `/:locale/app/qr-menus`.

## Daily Operations

- **Operations Command Center (`/:locale/app/command-center`):** Track bookings, capacity utilization, arrivals, tasks, and alerts.
- **Multi-Service Ops (`/:locale/app/multi-service/ops`):** Coordinate sequential bookings (e.g., room + spa + dinner + transfer) without double-booking shared resources.
- **Housekeeping / Kitchen / Fleet:** Use dedicated operational queues under `/:locale/app/*`.

## Finance & Payouts

- Open **Financial Operations Center (`/:locale/app/financial-ops`)** to view revenue breakdowns, commission rules, refund requests, and settlement schedules.
- In `DEMO` or `CONNECTED_PILOT` mode, payments are simulated (`real_money_moved=false`). Live bank payouts activate only in verified `PRODUCTION` mode.
- Export formula-safe CSV statements for accounting reconciliation.
