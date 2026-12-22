# NTrip Business Studio & Onboarding V2

- **Files**: `src/pages/mega/BusinessStudioPage.tsx`, `src/services/catalogImportService.ts`
- **Route**: `/:locale/app/business-studio`

## Capabilities
- No-code venue customization: unique slug enforcement (blocks collisions across venues), tagline, promo banner, draft/publish flags, public preview link.
- Future interface placeholders clearly labeled: custom domain DNS binding and embed iframe snippet.
- **Partner Onboarding V2**: 11 partner types (`PARTNER_TYPES_11`), CSV & JSON importer with quoted-CSV parsing, validation errors, duplicate detection against catalog & batch, preview table, commit batch skipping duplicates, non-destructive batch rollback (idempotent), and 6-check venue readiness score (`0–100%`).
