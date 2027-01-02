'use client';
import { useTranslations } from 'next-intl';
import { RotateCcw, RotateCw } from 'lucide-react';

/** The buttons that turn a car: by a quarter, and a little. */
export function Turns({ disabled, turn }: { disabled: boolean; turn: (degrees: number) => void }) {
  const t = useTranslations('parking');
  return (
    <div className="turns" role="group" aria-label={t('turn')}>
      <button className="outline-btn" aria-label={t('turnLeft')} disabled={disabled} onClick={() => turn(-90)}>
        <RotateCcw />
        90°
      </button>
      <button className="outline-btn" aria-label={t('turnRight')} disabled={disabled} onClick={() => turn(90)}>
        <RotateCw />
        90°
      </button>
      <button aria-label={t('fineLeft')} disabled={disabled} onClick={() => turn(-15)}>
        −15°
      </button>
      <button aria-label={t('fineRight')} disabled={disabled} onClick={() => turn(15)}>
        +15°
      </button>
    </div>
  );
}
