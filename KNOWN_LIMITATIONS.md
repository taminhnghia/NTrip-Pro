# Demo Accounts & Known Limitations

## Demo Accounts (No Real Password Required)

| Role | Name | Email | Scope |
|------|------|-------|-------|
| R02 Company Owner | Nguyễn Hoàng Long | `owner@ntrip-demo.vn` | All companies & properties |
| R06 Property Manager | Trần Thu Thảo | `manager@ntrip-demo.vn` | Assigned properties (`prop-01`, `prop-07`, `prop-10`) |
| R09 Receptionist | Lê Bảo Ngọc | `reception@ntrip-demo.vn` | Front desk & bookings, no finance admin |
| R11 Housekeeping | Phạm Thị Hoa | `housekeeping@ntrip-demo.vn` | Cleaning tasks only, no finance or inspection approval |
| R13 Accountant | Võ Quang Minh | `accountant@ntrip-demo.vn` | Finance, expenses, contracts, reports |
| R04 Property Owner | Trần Thị Thu Hà | `propowner@ntrip-demo.vn` | Scoped strictly to `prop-02` (Pine Valley Hotel) |

## Known Limitations (v1.0.0 DEMO)

- Persistence uses browser-local **IndexedDB**. Multi-user concurrent booking locking requires a transactional PostgreSQL/Supabase backend in Production mode.
- RBAC is enforced in the client UI and store; Production deployment **must** enforce authorization and tenant isolation server-side (e.g., PostgreSQL Row-Level Security).
- OTA connections (Booking.com, Agoda, Airbnb, Traveloka, Expedia, Trip.com) and NTrip Marketplace sync are simulated adapters.
- Exchange rates are fixed demonstration rates clearly labeled in the UI.
- Navi Pro uses deterministic local operational analytics in DEMO mode; Gemini server-side proxy integration is reserved for Production.
- Financial and owner settlement statements are management reports and do not claim statutory tax/accounting compliance.
- P2 roadmap modules (Warehouse, Purchasing, Smart Hotel IoT, Automation Engine, Marketing Campaigns, Affiliate/Creator Management) are flagged as roadmap/disabled until built.
