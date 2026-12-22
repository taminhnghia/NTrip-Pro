# NTrip Pro — Business Operations Command Center (Release 04)

## Overview
- **Route**: `/:locale/app/command-center` (`src/pages/mega/OperationsCommandCenterPage.tsx`)
- **Access Guard**: Protected by `AuthGuard` + `PartnerGuard` (client-side DEMO UX guards only).

## Live KPIs & Data Sources
All metrics derive strictly from live local IndexedDB slices (zero fabricated counters):
- **Today Bookings** (`multiService.bookings` + V3/V4 lines)
- **Arrivals Today & Active Visits** (`db.reservations`, `multiService.bookings`)
- **Walk-In Queue** (`multiService.walkInQueue`)
- **Available Rooms** (`db.physicalRooms` where `active && occupancyStatus === 'VACANT'`)
- **Available Vehicles** (`db.v14.fleetVehicles` where `active && operationalStatus === 'AVAILABLE'`)
- **Active Equipment Contracts** (`release04.equipmentContracts`)
- **Kitchen Queue** (`db.mega.posOrders` where `status === 'OPEN' || status === 'PREPARING'`)
- **Unpaid Order Lines** (`release03.v3Orders`)
- **Pending Refunds** (`release04.refundRequests`)
- **Ledger Integrity** (`runFinancialReconciliationV3`)

## Interactive Workflows
- **Filters**: Venue, Business Unit, and simulated DEMO Operator Role (`EMPLOYEE`, `MANAGER`, `FINANCE`, `ADMIN`, `CUSTOMER`).
- **Refund Approval Queue**: Approve or reject customer refund requests via `decideRefundRequestV4`. Permission matrix blocks `CUSTOMER` and `EMPLOYEE`.
- **Order Fulfillment Queue**: Confirm held orders (`confirmHeldOrderV3`), fulfill confirmed lines (`fulfillOrderLineV3` → shifts Deferred to Earned Revenue and transitions domain adapter record), and cancel unpaid lines (`cancelOrderLineV4`).
- **Business Studio V2 (`/:locale/app/business-studio`)**: Brand color presets, logo upload (≤250 KB), section visibility/ordering, desktop/mobile preview, config snapshots + restore, downloadable deterministic SVG DEMO QR code, shareable URL copy, CSV/JSON catalog importer with non-destructive rollback.
- **Super Admin V3 (`/:locale/app/super-admin-v3`)**: Adds Refund Approval Queue tab, Multi-Dimensional Reconciliation (`byOrder`, `byCustomer`, `byVenue`, `byUnit`), Partner Acquisition Leads review, Web Locks status indicator, and JSON backup preview validator (`previewBackupJsonSummary`).
