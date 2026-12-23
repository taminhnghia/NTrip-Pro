# MEDIA ASSET REGISTRY (MEGA RELEASE 07)

## Overview
`src/config/mediaRegistry.ts` provides a structured metadata layer across all **28** supported media categories (`COFFEE`, `RESTAURANT`, `SPA`, `WORKSHOP`, `SPORTS`, `PICKLEBALL`, `STAY`, `TOUR`, `VEHICLE`, etc.).

## Structured Schema (`MediaAssetMetadata`)
Every call to `getMediaAssetMetadata(category, seedKey, title, aspectRatio)` returns:
- `url`: Bundled local photograph (when available) or deterministic category SVG data URI.
- `category`: One of the 28 canonical `MediaCategory` values.
- `altText`: Descriptive accessibility alt text marked illustrative.
- `source`: `BUNDLED_LOCAL_ASSET` or `GENERATED_CATEGORY_SVG`.
- `license`: Local demo asset license or original procedural SVG license.
- `attribution`: `NTrip Pro Local Media Bundle` or `NTrip Pro Category Artwork Generator`.
- `aspectRatio`: `'16/10' | '4/3' | '3/4' | '1/1'`.
- `fallbackUrl`: Guaranteed local SVG fallback for offline or load-error states.
- `isIllustrative`: `true`.
- `disclaimer`: Explicit notice that media assets are illustrative for fictional DEMO showcases.

## Auditing
`buildMediaAssetRegistrySnapshot()` returns all 28 category entries and is verified in `src/tests/release07.excellence.test.ts`.
