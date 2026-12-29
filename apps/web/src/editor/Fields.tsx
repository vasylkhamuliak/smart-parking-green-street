import { useState } from 'react';
import { TEXT_LIMIT } from '@spgs/yard';
import { useLocale, useTranslations } from 'next-intl';
import { useNumbers } from '../i18n/numbers';
import { parseNumber } from './view';
interface Props {
  label: string;
  value: string;
  unit?: string;
  accept: (raw: string) => boolean;
}
export function Field({ label, value, unit, accept }: Props) {
  const t = useTranslations('inspector');
  const [draft, set] = useState<string | null>(null);
  const [invalid, warn] = useState(false);
  return (
    <label className="field">
      <span>{label}</span>
      <span className="box">
        <input
          aria-label={label}
          aria-invalid={invalid}
          data-editing={draft !== null && draft !== value}
          inputMode={unit ? 'decimal' : 'text'}
          maxLength={unit ? 32 : TEXT_LIMIT}
          value={draft ?? value}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            set(e.target.value);
            warn(false);
          }}
          onBlur={() => {
            if (draft !== null && draft !== value) warn(!accept(draft));
            set(null);
          }}
          onKeyDown={(e) => {
            if (e.code === 'Enter') {
              e.preventDefault();
              e.currentTarget.blur();
            }
            if (e.code === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              set(null);
              warn(false);
            }
          }}
        />
        {unit && <span>{unit}</span>}
      </span>
      {invalid && <small role="alert">{t('badValue')}</small>}
    </label>
  );
}
export function Numeric({
  label,
  value,
  change,
  positive = false,
  unit,
  clear,
}: {
  label: string;
  value: number | undefined;
  change: (n: number) => void;
  positive?: boolean;
  /** Metres when absent. */
  unit?: string;
  clear?: () => void;
}) {
  const locale = useLocale();
  const { number } = useNumbers();
  const t = useTranslations('units');
  return (
    <Field
      label={label}
      value={value === undefined ? '' : number(value, 6)}
      unit={unit ?? t('metre')}
      accept={(raw) => {
        if (!raw.trim() && clear) {
          clear();
          return true;
        }
        const num = parseNumber(raw, locale);
        if (num === undefined || (positive && num <= 0) || (!unit && Math.abs(num) > 1e6)) return false;
        if (num !== value) change(num);
        return true;
      }}
    />
  );
}
