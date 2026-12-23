# Transactional Email Setup Guide (Resend)

- **Serverless Endpoint:** `POST /api/notifications/email` (`api/notifications/email.ts`)
- **Provider API:** `https://api.resend.com/emails`
- **Supported Locales:** Vietnamese (`vi`), English (`en`), Chinese (`zh`), Japanese (`ja`)

## Required Server-Only Environment Variables

- `RESEND_API_KEY` — Server-side Resend API key (NEVER prefix with `VITE_`).
- `EMAIL_FROM` — Verified sender address (e.g., `NTrip Pro <no-reply@your-domain>`).

## Domain DNS Verification

1. Add your sending domain inside **Resend → Domains**.
2. Create the exact SPF, DKIM, and DMARC records shown by Resend at your DNS provider.
3. Wait until Resend displays status **Verified**.

## Supported Templates & Delivery Audit

Ten transactional templates are supported across booking confirmation, cancellation, hold expiry, payment receipt, refund update, partner onboarding, settlement notice, and operational alerts. Delivery attempts are tracked in `public.notification_deliveries` (migration `0006`).
