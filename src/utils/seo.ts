// ============================================================================
// NTRIP PRO — MEGA RELEASE 07 · SECTION 14
// Localized SEO, Canonical, Hreflang, Open Graph, Noindex & JSON-LD Helper.
// Fictional demo listings & private portal routes are strictly marked noindex.
// ============================================================================

import type { SupportedLocale as Locale } from '../config/app';

export const SUPPORTED_SEO_LOCALES: readonly Locale[] = ['vi', 'en', 'zh', 'ja'];
export const DEFAULT_SITE_ORIGIN = 'https://ntrip-pro.vercel.app';

export interface SeoMetadataInput {
  locale: Locale;
  pathWithoutLocale: string; // e.g. '', '/stays', '/map', '/app/dashboard'
  title: string;
  description: string;
  isDemoListing?: boolean;
  isPrivateRoute?: boolean;
  imageUrl?: string;
  origin?: string;
}

export interface SeoMetadataResult {
  title: string;
  description: string;
  canonicalUrl: string;
  robots: 'index, follow' | 'noindex, nofollow';
  hreflangs: Array<{ hreflang: string; href: string }>;
  openGraph: {
    title: string;
    description: string;
    url: string;
    type: 'website';
    locale: string;
    image?: string;
  };
}

const OG_LOCALE_MAP: Record<Locale, string> = {
  vi: 'vi_VN',
  en: 'en_US',
  zh: 'zh_CN',
  ja: 'ja_JP',
};

const PRIVATE_ROUTE_PREFIXES = ['/app', '/admin', '/partner/portal', '/login', '/universal-cart', '/checkout'];
const DEMO_LISTING_PREFIXES = ['/listing/', '/storefront-360/', '/p/'];

export function isPrivateOrAdminRoute(pathWithoutLocale: string): boolean {
  const normalized = pathWithoutLocale.startsWith('/') ? pathWithoutLocale : `/${pathWithoutLocale}`;
  return PRIVATE_ROUTE_PREFIXES.some((prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`) || normalized.startsWith(`${prefix}?`));
}

export function isFictionalDemoRoute(pathWithoutLocale: string): boolean {
  const normalized = pathWithoutLocale.startsWith('/') ? pathWithoutLocale : `/${pathWithoutLocale}`;
  return DEMO_LISTING_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

export function buildSeoMetadata(input: SeoMetadataInput): SeoMetadataResult {
  const origin = (input.origin ?? DEFAULT_SITE_ORIGIN).replace(/\/+$/, '');
  const cleanPath = input.pathWithoutLocale
    ? input.pathWithoutLocale.startsWith('/')
      ? input.pathWithoutLocale
      : `/${input.pathWithoutLocale}`
    : '';
  const canonicalUrl = `${origin}/${input.locale}${cleanPath}`;
  const shouldNoindex =
    Boolean(input.isPrivateRoute) ||
    Boolean(input.isDemoListing) ||
    isPrivateOrAdminRoute(cleanPath) ||
    isFictionalDemoRoute(cleanPath);

  const hreflangs: Array<{ hreflang: string; href: string }> = SUPPORTED_SEO_LOCALES.map((loc) => ({
    hreflang: loc,
    href: `${origin}/${loc}${cleanPath}`,
  }));
  hreflangs.push({ hreflang: 'x-default', href: `${origin}/vi${cleanPath}` });

  return {
    title: input.title,
    description: input.description,
    canonicalUrl,
    robots: shouldNoindex ? 'noindex, nofollow' : 'index, follow',
    hreflangs,
    openGraph: {
      title: input.title,
      description: input.description,
      url: canonicalUrl,
      type: 'website',
      locale: OG_LOCALE_MAP[input.locale],
      image: input.imageUrl,
    },
  };
}

export function buildWebsiteJsonLd(origin = DEFAULT_SITE_ORIGIN, locale: Locale = 'vi') {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'NTrip Pro',
    url: `${cleanOrigin}/${locale}`,
    inLanguage: SUPPORTED_SEO_LOCALES,
    description:
      'Multi-industry service marketplace and hospitality operating platform demonstration (DEMO environment, synthetic data).',
  };
}

/**
 * Safe DOM helper to sync document head tags when navigating between localized routes.
 * Never injects raw HTML strings.
 */
export function applySeoMetadataToDocument(meta: SeoMetadataResult): void {
  if (typeof document === 'undefined') return;
  document.title = meta.title;

  const upsertMeta = (attr: 'name' | 'property', key: string, content: string) => {
    let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute(attr, key);
      document.head.appendChild(el);
    }
    el.setAttribute('content', content);
  };

  upsertMeta('name', 'description', meta.description);
  upsertMeta('name', 'robots', meta.robots);
  upsertMeta('property', 'og:title', meta.openGraph.title);
  upsertMeta('property', 'og:description', meta.openGraph.description);
  upsertMeta('property', 'og:url', meta.openGraph.url);
  upsertMeta('property', 'og:type', meta.openGraph.type);
  upsertMeta('property', 'og:locale', meta.openGraph.locale);

  let canonical = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.setAttribute('rel', 'canonical');
    document.head.appendChild(canonical);
  }
  canonical.setAttribute('href', meta.canonicalUrl);
}
