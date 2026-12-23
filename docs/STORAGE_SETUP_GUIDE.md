# Supabase Storage Setup Guide

Migration `supabase/migrations/202612230006_storage_notifications_and_payos.sql` creates two buckets (guarded safely if `storage.buckets` exists) and the `public.media_assets` metadata table:

| Bucket | Visibility | Purpose |
| --- | --- | --- |
| `ntrip-public-media` | Public Read | Storefront banners, room/tour/service photos, partner logos |
| `ntrip-private-docs` | Private (Signed URLs only) | Business licenses, contracts, invoices, KYC documents |

## Security Rules

1. Never store private contracts, IDs, or tax documents in `ntrip-public-media`.
2. Require authenticated tenant-scoped ownership checks for uploads and deletes.
3. Validate MIME types (`image/jpeg`, `image/png`, `image/webp`, `application/pdf`) and file size limits in Storage bucket settings before go-live.
4. Use short-lived signed URLs (`<= 15 minutes`) when downloading files from `ntrip-private-docs`.
5. Run periodic cleanup of unreferenced records via `/api/cron/operations`.
