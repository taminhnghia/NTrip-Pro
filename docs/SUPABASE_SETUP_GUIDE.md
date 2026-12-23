# Supabase Setup Guide (Migrations 0001–0006)

1. Create a **dedicated** Supabase PostgreSQL project for NTrip Pro (keep Staging and Production strictly separate; never share with the standalone NTrip database).
2. Copy the Project URL (`VITE_SUPABASE_URL`) and Public Anon Key (`VITE_SUPABASE_ANON_KEY`). Store `SUPABASE_SERVICE_ROLE_KEY` and `SUPABASE_DB_URL` **only** in server-side Vercel env vars.
3. Apply migrations in exact chronological order via Supabase CLI (`supabase db push`) or SQL Editor:
   1. `supabase/migrations/202612230001_ntrip_pro_foundation.sql` (27 core multi-tenant tables)
   2. `supabase/migrations/202612230002_rls_and_security.sql` (`ENABLE`/`FORCE ROW LEVEL SECURITY`, `auth.uid()`)
   3. `supabase/migrations/202612230003_pilot_constraints_and_triggers.sql` (immutability & `confirm_booking_atomic`)
   4. `supabase/migrations/202612230004_security_hardening_and_tracking.sql` (`schema_migrations`, cross-tenant FK guards, self-elevation block)
   5. `supabase/migrations/202612230005_atomic_booking_v2_and_finance.sql` (refunds, commissions, replay guard, v2 RPCs)
   6. `supabase/migrations/202612230006_storage_notifications_and_payos.sql` (payOS configs/webhooks, email deliveries, cron runs, media assets, storage buckets)
4. Verify in SQL Editor:
   ```sql
   SELECT version, applied_at FROM public.schema_migrations ORDER BY version;
   ```
5. In **Authentication → URL Configuration**, add redirect URLs for `/vi`, `/en`, `/zh`, and `/ja` on both preview and custom production domains.
6. Confirm anonymous requests cannot read `orders`, `booking_groups`, `financial_ledger_entries`, or `payos_webhook_events`.
