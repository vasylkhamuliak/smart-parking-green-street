'use client';
import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Editor } from '../../editor/Editor';
import { demoYard } from '../../editor/demo';

export default function Demo() {
  const t = useTranslations();
  const demo = useTranslations('demo');
  const [doc] = useState(() => demoYard(demo));
  const changed = useRef(false);
  function home() {
    if (!changed.current || window.confirm(t('app.discard'))) location.assign('/');
  }
  return (
    <main>
      <Editor
        guest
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
