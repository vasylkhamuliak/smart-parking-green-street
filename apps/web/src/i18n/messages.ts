import en from '../messages/en.json';
import uk from '../messages/uk.json';
import type { Locale } from './locale';

// The type makes a key that exists only in Ukrainian a compile error. The unit test checks the other direction.
export const catalogs: Record<Locale, typeof uk> = { uk, en };

declare module 'next-intl' {
  interface AppConfig {
    Locale: Locale;
    Messages: typeof uk;
  }
}
