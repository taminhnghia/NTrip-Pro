# Connected Pilot Test Environment Guide (Mega Release 10)

## Operating Mode Separation
| Mode | Data Store | Auth | Payments | Fallback Allowed? |
| :--- | :--- | :--- | :--- | :--- |
| `DEMO` | Local IndexedDB | Client DEMO selector | Simulated (`real_money_moved=false`) | N/A |
| `CONNECTED_PILOT` | Isolated Supabase PostgreSQL | Supabase Auth JWT (in-memory Bearer) | Simulated (`real_money_moved=false`) | **NO — fails visibly** |

## Workflow: `.github/workflows/connected-pilot-tests.yml`
- **Production protection**: Refuses any `target_env` matching `prod`, `production`, or `live`.
- **Honest missing-secret reporting**: Emits `::warning::BLOCKED/SKIPPED` when `PILOT_SUPABASE_*` secrets are absent so it never claims a false live verification PASS.
- **Repeatable migrations**: Checks `public.schema_migrations` by migration version before executing each `.sql` file and records its SHA-256 checksum after applying.
- **Required secrets (isolated test project only)**:
  - `PILOT_SUPABASE_DB_URL`
  - `PILOT_SUPABASE_URL`
  - `PILOT_SUPABASE_ANON_KEY`
- **RLS audit**: Queries `pg_tables` for any `public` table with `rowsecurity = false` after migration completes.
