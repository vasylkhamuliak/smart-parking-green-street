import { useMemo } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { format } from '../editor/view';

/** Numbers and lengths in the current language. */
export function useNumbers() {
  const locale = useLocale();
  const t = useTranslations('units');
  return useMemo(() => {
    const number = (n: number, precision?: number) => format(n, locale, precision);
    const metres = (n: number) => t('m', { value: number(n) });
    return {
      number,
      metres,
      area: (n: number) => t('m2', { value: number(n) }),
      size: (width: number, depth: number) => t('size', { width: number(width), depth: number(depth) }),
      /** Picks a unit that keeps the scale bar text short. */
      scale: (n: number) =>
        n >= 1000
          ? t('km', { value: number(n / 1000) })
          : n < 0.01
            ? t('mm', { value: number(n * 1000) })
            : n < 1
              ? t('cm', { value: number(n * 100) })
              : metres(n),
    };
  }, [locale, t]);
}
