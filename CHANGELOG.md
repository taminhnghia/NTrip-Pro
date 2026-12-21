# Changelog

## v1.1.0 — Independent Two-Sided Travel Marketplace & Partner SaaS Platform
- Shifted product architecture so **NTrip Pro** operates completely independently (external NTrip adapter disabled by default).
- Set root `/` default route to the public **Customer Travel Marketplace (FE01)**.
- Added 6 separated experiences: FE01 Marketplace, FE02 SaaS Marketing (`/business`), FE03 Partner Website (`/p/:slug`, 0% default commission), FE04 Guest Portal QR (`/guest/:slug`, authenticated stay session + duplicate-safe folio charges), BE01 Partner Portal (`/app/*` preserving all v1.0.0 PMS workflows + Partner Inbox, Fleet & Tours, Website Builder, Commissions), and BE02 Platform Admin (`/admin`, `/admin/distribution`).
- Implemented deterministic **Smart Matching** (100% weights: match 25%, price 20%, quality 15%, distance 10% with GPS redistribution, response 10%, fulfillment 10%, cancellation 5%, fairness 5%), **Multi-Mode Distribution Engine** (Direct, Smart Matching, Auto-Assign requiring consent, RFQ, Manual), **Commission Engine** (excluding refundable deposits, 0% direct bookings, reversal & duplicate-safe settlement batches), and **Marketplace Inventory Service**.
- Added deterministic v1.1.0 demo seed linked directly to existing v1.0.0 PMS properties: 30 destinations, 100 stays, 60 tours, 100 motorbikes, 50 cars, 30 transfers, 50 attraction tickets, 30 experiences, 25 packages, 300 customers, 500 orders, 100 distribution requests, 50 quotations, 120 commission entries, 30 settlements.
- Expanded 4-language parity (`vi`, `en`, `zh`, `ja`) across all marketplace, partner, and admin keys.
- Added `src/tests/v11.marketplace.test.ts` regression suite.

## v1.0.0 — Hospitality Operations SaaS Baseline
- Complete PMS, Calendar, Reservations, Front Desk, Room Board, Housekeeping, Maintenance, Pricing, CRM, Services/POS, Finance, Owners/Contracts, 20 Operational Reports, Navi Pro AI, RBAC, and IndexedDB demo persistence.
