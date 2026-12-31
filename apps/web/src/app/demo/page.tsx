'use client';
import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Editor } from '../../editor/Editor';
import { demoYard } from '../../editor/demo';
import { DemoScene, type Mode } from '../../scene3d/DemoScene';

export default function Demo() {
  const t = useTranslations();
  const demo = useTranslations('demo');
  const [doc] = useState(() => demoYard(demo));
  const [mode, setMode] = useState<Mode>('plan');
  const active = mode === 'loading' || mode === 'ready';
  const changed = useRef(false);
  function home() {
    if (!changed.current || window.confirm(t('app.discard'))) location.assign('/');
  }
  return (
    <main className="guest-demo">
      <div className="view-switch floating" role="group" aria-label={t('scene3d.view')}>
        <button aria-pressed={!active} onClick={() => setMode('plan')}>
          {t('scene3d.plan')}
        </button>
        <button
          aria-pressed={active}
          onClick={() => {
            if (!active) setMode('loading');
          }}
        >
          {t('scene3d.model')}
        </button>
      </div>
      {(mode === 'webgl' || mode === 'failed' || mode === 'loading') && (
        <div role="status" className="scene-message floating">
          {t(`scene3d.${mode}`)}
        </div>
      )}
      <Editor
        guest
        preview={
          active
            ? {
                visible: mode === 'ready',
                render: (doc) => (
                  <div className="scene-wrap" data-ready={mode === 'ready'}>
                    <DemoScene doc={doc} setMode={setMode} />
                  </div>
                ),
              }
            : undefined
        }
        source={{ doc, demo: true, revision: 0, warnings: [] }}
        busy={false}
        changed={changed}
        accountMenu={(_, controls) => controls}
        open={home}
        reload={home}
        cancelNew={home}
      />
    </main>
  );
}
