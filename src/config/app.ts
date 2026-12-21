export type AppMode = 'DEMO' | 'PRODUCTION';
export type SupportedLocale = 'vi' | 'en' | 'zh' | 'ja';
export type SupportedCurrency = 'VND' | 'USD' | 'CNY' | 'JPY';

export const APP_CONFIG = {
  appName: 'NTrip Pro',
  version: '1.3.1',
  mode: (import.meta.env.VITE_APP_MODE === 'PRODUCTION' ? 'PRODUCTION' : 'DEMO') as AppMode,
  defaultLocale: 'vi' as SupportedLocale,
  defaultCurrency: 'VND' as SupportedCurrency,
  defaultTimezone: 'Asia/Ho_Chi_Minh',
  defaultHoldDurationMinutes: 10,
  dbName: 'ntrip_pro_db',
  dbVersion: 1,
  storagePrefix: 'ntrip_pro_pref_',
  featureFlags: {
    advancedPos: false,
    warehouse: false,
    purchasing: false,
    smartHotel: false,
    automation: false,
    marketingCampaigns: false,
    creatorAffiliate: false,
    marketplaceEnabled: true,
    ntripExternalAdapterEnabled: false,
  },
  productionStatus: {
    supabaseConfigured: Boolean(import.meta.env.VITE_SUPABASE_URL),
    ntripApiConfigured: Boolean(import.meta.env.VITE_NTRIP_API_URL),
    geminiConfigured: Boolean(import.meta.env.VITE_GEMINI_PROXY_URL),
    nexoErpConfigured: false,
    vinaOfficeConfigured: false,
  },
} as const;

export const SUPPORTED_LOCALES: { code: SupportedLocale; label: string; intl: string }[] = [
  { code: 'vi', label: 'Tiếng Việt', intl: 'vi-VN' },
  { code: 'en', label: 'English', intl: 'en-US' },
  { code: 'zh', label: '简体中文', intl: 'zh-CN' },
  { code: 'ja', label: '日本語', intl: 'ja-JP' },
];

export const CURRENCY_CONFIG: Record<
  SupportedCurrency,
  { symbol: string; name: string; decimals: number; demoRateFromVnd: number }
> = {
  VND: { symbol: '₫', name: 'Vietnamese Dong', decimals: 0, demoRateFromVnd: 1 },
  USD: { symbol: '$', name: 'US Dollar', decimals: 2, demoRateFromVnd: 1 / 25400 },
  CNY: { symbol: '¥', name: 'Chinese Yuan', decimals: 2, demoRateFromVnd: 1 / 3520 },
  JPY: { symbol: '¥', name: 'Japanese Yen', decimals: 0, demoRateFromVnd: 1 / 165 },
};

export interface SaasPlan {
  id: string;
  code: 'FREE' | 'STARTER' | 'GROWTH' | 'BUSINESS' | 'PROFESSIONAL' | 'PREMIUM' | 'ENTERPRISE';
  name: string;
  minRooms: number;
  maxRooms: number | null;
  monthlyPriceVnd: number | null;
  features: string[];
  audienceKey: string;
}

export const SAAS_PLANS: SaasPlan[] = [
  {
    id: 'plan-free',
    code: 'FREE',
    name: 'Free',
    minRooms: 1,
    maxRooms: 3,
    monthlyPriceVnd: 0,
    audienceKey: 'plan_audience_free',
    features: ['Booking Calendar', 'Front Desk', 'Housekeeping', '1 Property'],
  },
  {
    id: 'plan-starter',
    code: 'STARTER',
    name: 'Starter',
    minRooms: 4,
    maxRooms: 10,
    monthlyPriceVnd: 149000,
    audienceKey: 'plan_audience_starter',
    features: ['Booking Calendar', 'Guest CRM', 'Services & Folio', 'Basic Reports'],
  },
  {
    id: 'plan-growth',
    code: 'GROWTH',
    name: 'Growth',
    minRooms: 11,
    maxRooms: 30,
    monthlyPriceVnd: 299000,
    audienceKey: 'plan_audience_growth',
    features: ['Pricing Calendar', 'NTrip Marketplace Demo', 'Channel Overview', 'Finance Ledger'],
  },
  {
    id: 'plan-business',
    code: 'BUSINESS',
    name: 'Business',
    minRooms: 31,
    maxRooms: 60,
    monthlyPriceVnd: 499000,
    audienceKey: 'plan_audience_business',
    features: ['Multi-Property', 'Owner Contracts', '20 Operational Reports', 'Navi Pro AI'],
  },
  {
    id: 'plan-pro',
    code: 'PROFESSIONAL',
    name: 'Professional',
    minRooms: 61,
    maxRooms: 100,
    monthlyPriceVnd: 799000,
    audienceKey: 'plan_audience_pro',
    features: ['Multi-Company', 'Role-Based Access', 'Owner Statements', 'Audit Logs'],
  },
  {
    id: 'plan-premium',
    code: 'PREMIUM',
    name: 'Premium',
    minRooms: 101,
    maxRooms: 200,
    monthlyPriceVnd: 1499000,
    audienceKey: 'plan_audience_premium',
    features: ['Unlimited Brands', 'Priority Sync Interfaces', 'Full BI Export', 'Dedicated Onboarding'],
  },
  {
    id: 'plan-enterprise',
    code: 'ENTERPRISE',
    name: 'Enterprise',
    minRooms: 201,
    maxRooms: null,
    monthlyPriceVnd: null,
    audienceKey: 'plan_audience_enterprise',
    features: ['Custom SLA', 'Private Deployment', 'ERP Integration', 'Custom Permissions'],
  },
];
