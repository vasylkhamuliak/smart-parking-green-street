import type { ReactNode } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { polygonArea } from '@spgs/yard';
import type { AdminYard } from '@spgs/shared';
import { format } from '../editor/view';
import { PlanPicture } from '../parking/PlanPicture';

/** A date as a person says it: today, this year without the year. */
export function useDay() {
  const t = useTranslations('admin');
  const locale = useLocale();
  return (iso: string, full = false) => {
    const date = new Date(iso);
    const now = new Date();
    if (!full && date.toDateString() === now.toDateString()) return t('today');
    return new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: full ? 'long' : 'short',
      ...((full || date.getFullYear() !== now.getFullYear()) && { year: 'numeric' }),
    }).format(date);
  };
}

/** Names a yard in one line. Names repeat, so what tells them apart goes with it. */
export const yardTitle = ({ name, address, creator }: AdminYard) =>
  [name, address ?? creator?.name].filter(Boolean).join(', ');

/** A yard in a list. The plan and the address tell apart yards with the same name. */
export function YardRow({ yard, time, children }: { yard: AdminYard; time?: string | null; children: ReactNode }) {
  const t = useTranslations('admin');
  return (
    <>
      <PlanPicture sketch={yard.sketch} />
      <span className="person">
        {yard.name}
        <small>{yard.address ?? t('noAddress')}</small>
        {children}
      </span>
      {time && <small className="when">{time}</small>}
    </>
  );
}

export function YardPlan({ yard }: { yard: AdminYard }) {
  const t = useTranslations('admin');
  return (
    <div className="record-plan">
      <PlanPicture sketch={yard.sketch} label={t('planOf', { name: yard.name })} />
      {!yard.sketch && <p>{t('noSketch')}</p>}
    </div>
  );
}

export function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export function PlanFact({ yard }: { yard: AdminYard }) {
  const t = useTranslations('admin');
  const locale = useLocale();
  if (!yard.sketch) return null;
  const area = format(Math.round(polygonArea(yard.sketch.boundary)), locale, 0);
  return <Fact name={t('fact.plan')}>{t('planSize', { count: yard.sketch.spaces.length, area })}</Fact>;
}

export function CreatorFact({ yard }: { yard: AdminYard }) {
  const t = useTranslations('admin');
  return (
    <Fact name={t('fact.creator')}>
      {yard.creator ? (
        <>
          {yard.creator.name}
          <small>{yard.creator.username}</small>
        </>
      ) : (
        t('creatorGone')
      )}
    </Fact>
  );
}
