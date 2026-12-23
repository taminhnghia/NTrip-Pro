# USER EXPERIENCE AUDIT (MEGA RELEASE 08)

## Findings & Fixes Applied
1. **Raw HTML SVG Injection in Business Studio (`BusinessStudioPage.tsx`):**
   - *Before:* QR preview rendered with `dangerouslySetInnerHTML={{ __html: qrSvg }}`.
   - *After:* Replaced with safe React `<img src="data:image/svg+xml;charset=utf-8,..." alt="..." />`.
2. **Inconsistent Currency Formatting on Map View (`SearchCatalogPage.tsx`):**
   - *Before:* Map list cards hardcoded `l.priceVnd.toLocaleString('vi-VN')₫`, ignoring active user currency (`USD`, `CNY`, `JPY`).
   - *After:* Wired `money()` from `useI18n()` into both the synchronized list and `SmartDiscoveryMap` (`formatPrice` prop).
3. **Missing Runtime SEO Head Sync on Catalog Routes (`SearchCatalogPage.tsx`):**
   - *Before:* `src/utils/seo.ts` existed without being invoked on search/catalog navigation.
   - *After:* `useEffect` now runs `applySeoMetadataToDocument(buildSeoMetadata(...))` per locale and mode.
4. **Smart Map V2 Accessibility & Offline Recovery (`SmartDiscoveryMap.tsx`):**
   - Added `Escape` key exit and body scroll lock for mobile fullscreen mode.
   - Added category filter chips directly in the map toolbar.
   - Added **Retry tiles** action inside offline/blocked error banner and SVG fallback on preview image `onError`.
   - Clarified distance strings explicitly as **straight-line Haversine estimates (not driving routes)**.
   - Added `role="button" tabindex="0"` labels on cluster and price pins.
5. **Loading Skeleton & Reduced-Motion Consistency:**
   - Added reusable `src/components/common/LoadingSkeleton.tsx` (`CARD_GRID`, `LIST`, `PANEL`) honoring `--nt-*` design tokens and `motion-reduce:animate-none`.
6. **Partner Studio Onboarding & Store Sync:**
   - Added accessible `role="progressbar"` readiness bar, venue opening hours & active service count inside mobile preview, and `await refresh()` inside `OperationsCommandCenterPage.tsx` after saving preparation task overrides.
