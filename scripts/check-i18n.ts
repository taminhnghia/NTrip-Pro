import { TRANSLATIONS } from '../src/locales/index';

const baseLocale = 'vi';
const baseDict = TRANSLATIONS[baseLocale];
const baseKeys = Object.keys(baseDict) as (keyof typeof baseDict)[];
const locales = ['vi', 'en', 'zh', 'ja'] as const;

let errors = 0;

function extractPlaceholders(text: string): string[] {
  const matches = text.match(/\{(\w+)\}/g) ?? [];
  return [...matches].sort();
}

for (const loc of locales) {
  const dict = TRANSLATIONS[loc];
  const keys = Object.keys(dict);

  for (const key of baseKeys) {
    if (!(key in dict)) {
      console.error(`[i18n] Missing key "${key}" in locale "${loc}"`);
      errors++;
      continue;
    }
    const val = dict[key];
    if (!val || !val.trim()) {
      console.error(`[i18n] Empty value for key "${key}" in locale "${loc}"`);
      errors++;
      continue;
    }
    const basePh = extractPlaceholders(baseDict[key]);
    const locPh = extractPlaceholders(val);
    if (basePh.join(',') !== locPh.join(',')) {
      console.error(`[i18n] Placeholder mismatch for "${key}" in "${loc}": expected [${basePh}], got [${locPh}]`);
      errors++;
    }
  }

  for (const key of keys) {
    if (!(key in baseDict)) {
      console.error(`[i18n] Extra unused key "${key}" in locale "${loc}"`);
      errors++;
    }
  }
}

if (errors > 0) {
  console.error(`i18n check failed with ${errors} error(s).`);
  process.exit(1);
} else {
  console.log(`i18n parity check passed: ${baseKeys.length} keys verified across ${locales.join(', ')}.`);
}
