import type { Locale } from '@/types/domain';
import { en, type LocalizationKey } from './en';
import { hi } from './hi';

export function t(locale: Locale, key: LocalizationKey): string {
  return (locale === 'hi' ? hi[key] : en[key]) ?? en[key];
}

export { en, hi, type LocalizationKey };
