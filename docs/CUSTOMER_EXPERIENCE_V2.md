# NTrip Pro — Customer Experience V2 (Release 04)

## Customer Super App V2 (`/:locale/super-app`)
- **Primary Navigation**: `HOME`, `DISCOVER`, `NEARBY`, `EXPERIENCES`, `BOOKINGS`, `ACCOUNT` + responsive mobile bottom navigation bar.
- **Home Sections**: Featured venues, available today, fictional DEMO recommendations, offers, recently viewed entries (`release04.recentlyViewed`), and upcoming reservations.
- **Account Tab**:
  - DEMO customer account switcher (`cust-guest`, `cust-an`, `cust-corp`, `cust-vip`) — clearly labeled local demonstration only.
  - Issued **Memberships** (`release04.memberships`) and **Gift Vouchers** (`release04.giftVouchers`).
  - Customer notifications inbox (`release04.customerNotifications`) with mark-as-read persistence.
  - Saved venues, favorite services, and support tickets.

## Customer-Safe Universal Cart (`/:locale/universal-cart`)
- Removed all operator-only controls (`Fulfill`, `Refund`, `Simulate reject`, internal ledger badges).
- Supports customer actions only: `CONFIRM`, `HOLD`, `QUOTE`, pay-later option (`collectAdvanceNow: false`), `Confirm Hold`, `Simulated Payment` (`recordPaymentV4`), `Request Cancellation` (`cancelOrderLineV4`), and `Request Refund` (`submitRefundRequestV4`).
- Simulated partial supplier rejection testing moved cleanly to **Demo Scenario Center #31**.

## Storefront 360 (`/:locale/storefront-360/:venueId`)
- Automatically records recently viewed venues (`trackRecentlyViewedV4`).
- Expanded F&B ordering modes: `TABLE_ONLY`, `PRE_ORDER`, `TAKEAWAY`, `SCHEDULED_PICKUP`, `GROUP_DINING`, plus dietary notes.
- Displays venue policies and customer review submission form (`submitReviewV4`).

## Partner Acquisition (`/:locale/partners`, `/:locale/become-partner`, `/:locale/affiliates`)
- Public pages supporting 7 tracks: `PARTNER`, `LIST_BUSINESS`, `AFFILIATE`, `SUPPLIER`, `RESELLER`, `ENTERPRISE`, `DEMO_REQUEST`.
- Persists inquiries locally inside `release04.partnerLeads` with explicit DEMO notice (no external CRM/email/billing).
