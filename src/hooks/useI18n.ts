import { useCallback } from 'react';
import { translate, type TranslationKey } from '../locales';
import { useAppStore } from '../stores/useAppStore';
import { formatMoney } from '../utils/currency';

export function useI18n() {
  const locale = useAppStore((s) => s.locale);
  const currency = useAppStore((s) => s.currency);

  const t = useCallback(
    (key: TranslationKey, params?: Record<string, string | number>) => translate(locale, key, params),
    [locale]
  );

  const money = useCallback(
    (amountVnd: number, opts?: { compact?: boolean }) => formatMoney(amountVnd, currency, locale, opts),
    [currency, locale]
  );

  return { t, locale, currency, money };
}
