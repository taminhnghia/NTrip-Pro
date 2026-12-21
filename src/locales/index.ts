import type { SupportedLocale } from '../config/app';
import { vi, type TranslationDict, type TranslationKey } from './vi/common';
import { en } from './en/common';
import { zh } from './zh/common';
import { ja } from './ja/common';

export const TRANSLATIONS: Record<SupportedLocale, TranslationDict> = {
  vi,
  en,
  zh,
  ja,
};

export function translate(
  locale: SupportedLocale,
  key: TranslationKey,
  params?: Record<string, string | number>
): string {
  const dict = TRANSLATIONS[locale] ?? vi;
  let text: string = dict[key] ?? vi[key] ?? key;
  if (params) {
    Object.entries(params).forEach(([k, v]) => {
      text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
    });
  }
  return text;
}

export type { TranslationKey, TranslationDict };
