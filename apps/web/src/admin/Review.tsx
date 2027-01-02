'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { AdminYard } from '@spgs/shared';
import { AdminFrame } from './AdminFrame';
import { DeclineDialog } from './DeclineDialog';
import { Desk, type News } from './Desk';
import { CreatorFact, Fact, PlanFact, useDay, YardPlan, YardRow } from './YardParts';
import { decide } from './decisions';
import { useDesk } from './use-desk';
import { useWork } from './use-work';

export function Review() {
  return <AdminFrame section="review">{({ recount }) => <Queue recount={recount} />}</AdminFrame>;
}

const waiting = { status: 'PENDING' };

/** Waiting yards. A decision opens the next one, and the strip above it takes the decision back. */
function Queue({ recount }: { recount: () => void }) {
  const t = useTranslations('admin');
  const day = useDay();
  const desk = useDesk<AdminYard>('admin/yards', waiting);
  const work = useWork(desk.refresh);
  const [news, setNews] = useState<News | null>(null);
  const [declining, setDeclining] = useState<AdminYard | null>(null);

  function decided(before: AdminYard, after: AdminYard) {
    const index = desk.leave(before.id, 'record');
    recount();
    setNews({
      text: t(after.status === 'APPROVED' ? 'approved' : 'declined', { name: after.name }),
      undo: async () => {
        desk.reopen(await decide(after.id, { status: 'PENDING', note: null }), index);
        recount();
        setNews({ text: t('waitsAgain', { name: after.name }) });
      },
    });
  }

  const total = desk.list.total;
  return (
    <>
      <Desk
        desk={desk}
        heading={!desk.list.items ? t('section.review') : total ? t('waiting', { count: total }) : t('allReviewed')}
        row={(yard) => (
          <YardRow yard={yard} time={yard.requestedAt && day(yard.requestedAt)}>
            <small>{yard.creator?.name ?? t('creatorGone')}</small>
          </YardRow>
        )}
        empty={<p className="desk-note">{t('emptyQueue')}</p>}
        backLabel={t('section.review')}
        news={news}
        setNews={setNews}
      >
        {(yard) => {
          const failure = work.failure(yard.id);
          return (
            <article className="record with-bar">
              <h2 tabIndex={-1}>{yard.name}</h2>
              {yard.status === 'PENDING' ? (
                <div className="record-actions">
                  {failure && <p role="alert">{t(`error.${failure}`)}</p>}
                  <button
                    className="primary"
                    disabled={work.busy(yard.id)}
                    onClick={() =>
                      void work.run(yard.id, async () =>
                        decided(yard, await decide(yard.id, { status: 'APPROVED', note: null })),
                      )
                    }
                  >
                    {t('approve')}
                  </button>
                  <button
                    className="outline-btn"
                    aria-haspopup="dialog"
                    disabled={work.busy(yard.id)}
                    onClick={() => setDeclining(yard)}
                  >
                    {t('decline')}
                  </button>
                </div>
              ) : (
                <div className="record-actions">
                  <p>{t('alreadyDecided')}</p>
                  <Link className="public-action" href={'/admin/yards?id=' + yard.id}>
                    {t('openInYards')}
                  </Link>
                </div>
              )}
              <YardPlan yard={yard} />
              <div className="record-rest">
                <dl className="record-facts">
                  <Fact name={t('fact.address')}>{yard.address ?? t('noAddress')}</Fact>
                  <CreatorFact yard={yard} />
                  <PlanFact yard={yard} />
                  {yard.requestedAt && <Fact name={t('fact.sent')}>{day(yard.requestedAt, true)}</Fact>}
                </dl>
                <Link className="public-action" href={'/yards/' + yard.id}>
                  {t('openMap')}
                </Link>
              </div>
            </article>
          );
        }}
      </Desk>
      {declining && (
        <DeclineDialog
          yard={declining}
          close={() => setDeclining(null)}
          declined={(next) => decided(declining, next)}
        />
      )}
    </>
  );
}
