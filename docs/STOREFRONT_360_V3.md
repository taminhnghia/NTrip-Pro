# SUPER STOREFRONT 360 V3 (MEGA RELEASE 07)

Mega Release 07 preserves and reuses the single unified Storefront 360 engine without duplication:

- **Layout Engine:** `src/services/storefrontLayoutEngine.ts` (`INDUSTRY_LAYOUT_PROFILES_16`).
- **Page & Components:** `src/pages/marketplace/Storefront360Page.tsx` and `src/components/storefront/*`.
- **Canonical Routing:** `/:locale/storefront-360`, `/:locale/storefront-360/:venueId`, and slug storefronts `/:locale/p/:slug`.
- **SEO Safety:** Fictional demo storefront routes (`/storefront-360/*`, `/p/*`, `/listing/*`) are strictly marked `noindex, nofollow` via `src/utils/seo.ts` and excluded from `public/sitemap.xml`.
- **Media Fallback:** Uses `SafeImage` + `mediaRegistry.ts` structured fallbacks.
