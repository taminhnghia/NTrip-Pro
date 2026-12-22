# Supplier Isolation Report (Release 05)

## Isolation Guarantees Enforced
1. **Canonical Identity Gate (`src/services/canonicalIdentityResolver.ts`)**:
   - Accommodation lines reject unknown `propertyId`/`roomTypeId`, inactive properties/room types, and cross-property room type mismatches (`CROSS_SUPPLIER_REJECTED`).
   - Vehicle lines reject unknown, inactive, out-of-service, or cross-property/cross-supplier vehicles.
   - Workshop sessions and tour departures require exact ID matches; no silent fallback to another open session or departure.
   - Service packages and scheduled services verify `entity.venueId === line.venueId`.
2. **Explicit Substitution Audit**:
   - Substitutions are permitted **only** when `metadata.acceptedSubstitution === true`.
   - Every accepted substitution appends an immutable `SubstitutionRecord` to `multiService.release05.substitutions`.
3. **Cross-Supplier Transition Guard (`src/services/domainStateMachineV5.ts`)**:
   - Non-`ADMIN` actors whose `actorVenueId !== record.venueId` are blocked from mutating another supplier's records (`CROSS_SUPPLIER_REJECTED`).
4. **Calendar Boundary Guard (`src/services/universalResourceCalendar.ts`)**:
   - A resource ID currently held or allocated by another `supplierId` returns a conflict instead of double-allocating.

## Test Verification
- Verified in `src/tests/release05.integrity.test.ts` with 3 independent properties (`prop-iso-a`, `prop-iso-b`, `prop-iso-c`) sharing the identical room type name `"Deluxe King"` at distinct nightly rates (`1.2M`, `2.4M`, `3.6M` VND).
- Result: zero cross-property leakage, zero silent substitution, targeted cancellation isolated per reservation.
