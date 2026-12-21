# Production Readiness Checklist & Changelog

## Required Before Live Production

1. Provision PostgreSQL / Supabase backend with Row-Level Security (RLS) by `organization_id`, `company_id`, `property_id`, and `owner_id`.
2. Replace `demoDb.ts` with transactional server-side API repositories using serializable/advisory locks for booking inventory.
3. Implement real OAuth/JWT authentication and disable demo role switching when `APP_MODE=PRODUCTION`.
4. Connect verified live NTrip Marketplace API credentials and webhook signature verification.
5. Configure live payment gateways, email/SMS providers, and statutory e-invoicing (NEXO ERP / tax authority integration).
6. Configure server-side proxy for Gemini AI assistant if LLM responses are desired.
7. Run penetration testing, backup/recovery drills, and data retention/deletion compliance review.

## Changelog

### v1.0.0
- Initial complete NTrip Pro DEMO release.
- Multi-company, multi-brand, 10 properties, 173 physical rooms, 32 dorm beds, 500+ non-overlapping reservations, 310 guests, 42 services (incl. optional ROAR Coffee), 20 suppliers, 20 recurring expense schedules.
- 4-language i18n (`vi`, `en`, `zh`, `ja`) with automated parity script and 4-currency display switcher.
- Booking calendar, reservation lifecycle, check-in/checkout, auto housekeeping task creation & dedup, maintenance room blocks, pricing calendar, Guest CRM with PII masking, Finance & recurring expenses, Owner statements, NTrip demo adapter, 20 operational reports, Ctrl+K global search, Navi Pro local assistant, 10-step onboarding wizard, SaaS subscription plans.
