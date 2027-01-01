'use client';
import { useCallback, useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Yard3D } from './Yard3D';
import type { PointAt } from './renderer';
import type { View } from './yard';

type Mode = 'plan' | 'loading' | 'ready' | 'leaving' | 'webgl' | 'failed';

/** The flat plan with the 3D view over it. The camera starts and ends on the plan, so one turns into the other. */
export function Stage({
  children,
  panel,
  onTap,
  ...view
}: View & {
  children: ReactNode;
  panel?: (switcher: ReactNode) => ReactNode;
  onTap?: (pointAt: PointAt) => void;
}) {
  const t = useTranslations('scene3d');
  const [mode, setMode] = useState<Mode>('plan');
  const open = mode === 'loading' || mode === 'ready' || mode === 'leaving';
  const model = mode === 'loading' || mode === 'ready';
  const ready = useCallback(() => setMode('ready'), []);
  const left = useCallback(() => setMode('plan'), []);

  const switcher = (
    <div className="view-switch floating" role="group" aria-label={t('view')}>
      <button aria-pressed={!model} onClick={() => setMode((now) => (now === 'ready' ? 'leaving' : 'plan'))}>
        {t('plan')}
      </button>
      <button aria-pressed={model} onClick={() => setMode((now) => (now === 'ready' ? now : 'loading'))}>
        {t('model')}
      </button>
    </div>
  );
  return (
    <>
      <div className="stage">
        <div className="stage-plan" inert={mode === 'ready'}>
          {children}
        </div>
        {open && (
          <div className="scene-wrap" data-ready={mode !== 'loading'}>
            <Yard3D
              {...view}
              leaving={mode === 'leaving'}
              onReady={ready}
              onLeft={left}
              onFailure={setMode}
              onTap={onTap}
            />
          </div>
        )}
        {!panel && switcher}
        {(mode === 'loading' || mode === 'webgl' || mode === 'failed') && (
          <p role="status" className="scene-message floating">
            {t(mode)}
          </p>
        )}
      </div>
      {panel?.(switcher)}
    </>
  );
}
