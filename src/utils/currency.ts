import { CURRENCY_CONFIG, type SupportedCurrency, type SupportedLocale } from '../config/app';

export function convertFromVnd(amountVnd: number, currency: SupportedCurrency, customRate?: number): number {
  const cfg = CURRENCY_CONFIG[currency];
  const rate = customRate ?? cfg.demoRateFromVnd;
  return amountVnd * rate;
}

export function formatMoney(
  amountVnd: number,
  currency: SupportedCurrency = 'VND',
  locale: SupportedLocale = 'vi',
  options?: { compact?: boolean; customRate?: number }
): string {
  const cfg = CURRENCY_CONFIG[currency];
  const value = convertFromVnd(amountVnd, currency, options?.customRate);
  const intlLocale =
    locale === 'vi' ? 'vi-VN' : locale === 'zh' ? 'zh-CN' : locale === 'ja' ? 'ja-JP' : 'en-US';

  if (options?.compact) {
    const abs = Math.abs(value);
    const sign = value < 0 ? '-' : '';
    if (currency === 'VND') {
      if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toFixed(2)} tỷ ₫`;
      if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1)} tr ₫`;
      if (abs >= 1_000) return `${sign}${Math.round(abs / 1_000)}k ₫`;
    } else {
      if (abs >= 1_000_000) return `${sign}${cfg.symbol}${(abs / 1_000_000).toFixed(1)}M`;
      if (abs >= 1_000) return `${sign}${cfg.symbol}${(abs / 1_000).toFixed(1)}K`;
    }
  }

  return new Intl.NumberFormat(intlLocale, {
    style: 'currency',
    currency,
    minimumFractionDigits: cfg.decimals,
    maximumFractionDigits: cfg.decimals,
  }).format(Math.round(value * Math.pow(10, cfg.decimals)) / Math.pow(10, cfg.decimals));
}

export const formatCurrency = formatMoney;
