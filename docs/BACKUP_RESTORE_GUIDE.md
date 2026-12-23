# Backup & Restore Guide

## Database (Supabase PostgreSQL)

1. Enable **Daily Automated Backups** (and Point-in-Time Recovery / PITR on Pro plan before commercial launch).
2. Before applying any schema migration, take a manual snapshot or export:
   ```bash
   pg_dump "$SUPABASE_DB_URL" --format=custom --file="ntrip-pro-$(date +%Y%m%d).dump"
   ```
3. Store encrypted dumps outside the production project with restricted admin access.

## Restore Drill (Mandatory Before Go-Live)

1. Provision a fresh isolated **staging** Supabase project.
2. Restore the latest dump using `pg_restore --clean --if-exists --dbname="$STAGING_DB_URL" <file>.dump`.
3. Verify row counts on `organizations`, `booking_groups`, `orders`, `financial_ledger_entries`, and `schema_migrations`.
4. Confirm RLS remains enabled and forced across all tables.
5. Record the recovery time objective (RTO) and recovery point objective (RPO) in `docs/FINAL_PRODUCTION_READINESS.md`.

## Storage Buckets

Schedule periodic export/mirroring of `ntrip-private-docs` and `ntrip-public-media` to secondary encrypted object storage.
