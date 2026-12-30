import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { DemoModel } from './YardModel';

/** The way in: sign-in, registration and waiting for approval, beside the model of the fictional yard. */
export function Showcase({ children }: { children: ReactNode }) {
  const t = useTranslations('home');
  return (
    <section className="start welcome">
      <div className="showcase">
        <div className="showcase-content">{children}</div>
        <DemoModel label={t('plan')} />
      </div>
    </section>
  );
}
