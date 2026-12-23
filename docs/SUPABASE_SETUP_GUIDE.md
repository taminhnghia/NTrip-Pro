# Supabase Setup Guide (Isolated Connected Pilot)

This guide explains how to connect an **isolated non-production** Supabase project to NTrip Pro in `CONNECTED_PILOT` mode. Do not run demo seed imports against live customer databases.

## Prerequisites
- A dedicated Supabase Free/Staging project (no paid tier required for pilot validation).
- Supabase SQL Editor or `psql` with database connection string (`SUPABASE_DB_URL` kept strictly server-side).

## 1. Apply Forward-Only SQL Migrations
Apply the five versioned migrations in exact order (tracked via `public.schema_migrations`):
1. `supabase/migrations/202612230001_ntrip_pro_foundation.sql`
2. `supabase/migrations/202612230002_rls_and_security.sql`
3. `supabase/migrations/202612230003_pilot_constraints_and_triggers.sql`
4. `supabase/migrations/202612230004_security_hardening_and_tracking.sql`
5. `supabase/migrations/202612230005_atomic_booking_v2_and_finance.sql`

Example with `psql`:
```bash
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/202612230001_ntrip_pro_foundation.sql
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/202612230002_rls_and_security.sql
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/202612230003_pilot_constraints_and_triggers.sql
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/202612230004_security_hardening_and_tracking.sql
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/202612230005_atomic_booking_v2_and_finance.sql
```

## 2. Configure Supabase Auth
1. Enable Email/Password authentication in Supabase Auth settings.
2. Add your local (`http://localhost:3000`) and Vercel Preview URLs to Auth Redirect URLs for password recovery links.
3. Create an initial pilot user and insert matching rows into `public.user_profiles`, `public.organizations`, and `public.organization_memberships` (`role_code = 'PLATFORM_ADMIN'` or `'COMPANY_OWNER'`).

## 3. Configure Environment Variables
Copy `.env.example` to `.env.local` (never commit `.env.local`):
- `VITE_OPERATING_MODE=CONNECTED_PILOT`
- `VITE_SUPABASE_URL=https://<your-project>.supabase.co`
- `VITE_SUPABASE_ANON_KEY=<public-anon-key-only>`

**Important:** Never put `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_DB_URL`, or `NTRIP_API_SIGNING_SECRET` under a `VITE_` prefix. `src/config/runtimeMode.ts` automatically detects and rejects privileged keys accidentally placed in `VITE_SUPABASE_ANON_KEY`.

## 4. Verify in System Health Center
1. Sign in as a `PLATFORM_ADMIN`.
2. Navigate to `/:locale/admin/system-health`.
3. Click **Run Diagnostics** and confirm:
   - Mode: `CONNECTED_PILOT`
   - Connected: `Yes`
   - Target Migration: `202612230003_pilot_constraints_and_triggers`
   - Zero configuration warnings/errors.
