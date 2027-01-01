'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { Map as MapIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Editor } from '../../../editor/Editor';
import { demoPlan, keepDemoPlan } from '../../../parking/demo-source';

export default function DemoEditor() {
  const t = useTranslations();
  const demo = useTranslations('demo');
  const [doc] = useState(() => demoPlan(demo));
  const changed = useRef(false);
  const router = useRouter();
  function home() {
    // Without a reload the start page stays: a fresh load would lead a signed-in visitor to the own yard.
    if (!changed.current || window.confirm(t('app.discard'))) router.push('/');
  }
  return (
    <main>
      <Editor
        guest
        source={{ doc, demo: true, revision: 0, warnings: [] }}
        busy={false}
        changed={changed}
        // Without an account menu the way back to the map stays in the header, also on a phone.
        accountMenu={(_, controls) => (
          <>
            <Link className="access-link" href="/demo" aria-label={t('parking.title')} title={t('parking.title')}>
              <MapIcon className="lucide" />
            </Link>
            {controls}
          </>
        )}
        keep={(next) => keepDemoPlan(demo, next)}
        open={home}
        reload={home}
        cancelNew={home}
      />
    </main>
  );
}
