'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { AdminSummary, AdminYard, Person, YardDecision, YardFilter } from '@spgs/shared';
import { Avatar } from '../editor/Avatar';
import { PlaceDialog } from '../editor/PlaceFields';
import { post } from '../editor/access-client';
import { AdminFrame } from './AdminFrame';
import { AppointDialog } from './AppointDialog';
import { DeclineDialog } from './DeclineDialog';
import { DeleteDialog } from './DeleteDialog';
import { Desk, type News } from './Desk';
import { CreatorFact, Fact, PlanFact, useDay, YardPlan, YardRow } from './YardParts';
import { decide } from './decisions';
import { readRecord } from './records';
import { useDesk } from './use-desk';
import { useWork } from './use-work';

const filters = ['ALL', 'APPROVED', 'REJECTED', 'NO_ADMIN'] as const satisfies YardFilter[];

export function AllYards() {
  return (
    <AdminFrame section="yards">{({ summary, recount }) => <Yards summary={summary} recount={recount} />}</AdminFrame>
  );
}

type Ask = 'place' | 'appoint' | 'decline' | 'delete';

function Yards({ summary, recount }: { summary: AdminSummary | null; recount: () => void }) {
  const t = useTranslations('admin');
  const start = useTranslations('start');
  const params = useSearchParams();
  const filter = filters.find((name) => name === params.get('status')) ?? 'ALL';
  const desk = useDesk<AdminYard>('admin/yards', { status: filter });
  const work = useWork(desk.refresh);
  const [news, setNews] = useState<News | null>(null);
  const [asked, setAsked] = useState<{ yard: AdminYard; what: Ask } | null>(null);

  function show(next: YardFilter) {
    const url = new URL(location.href);
    if (next === 'ALL') url.searchParams.delete('status');
    else url.searchParams.set('status', next);
    // Another filter starts from its own first record.
    url.searchParams.delete('id');
    history.replaceState(null, '', url);
  }

  function changed(next: AdminYard, text: string, undo?: () => Promise<void>) {
    desk.put(next);
    recount();
    setNews({ text, ...(undo && { undo }) });
  }

  const message = { APPROVED: 'approved', REJECTED: 'declined', PENDING: 'waitsAgain' } as const;
  function decided(before: AdminYard, next: AdminYard) {
    changed(next, t(message[next.status], { name: next.name }), () =>
      decideOn(next, { status: before.status, note: before.status === 'REJECTED' ? before.note : null }, false),
    );
  }
  /** Taking a rejection back goes through the waiting state, the only one a yard is declined from. */
  async function decideOn(yard: AdminYard, decision: YardDecision, undoable = true) {
    if (yard.status === 'APPROVED' && decision.status === 'REJECTED') {
      await decide(yard.id, { status: 'PENDING', note: null });
    }
    const next = await decide(yard.id, decision);
    if (undoable) decided(yard, next);
    else changed(next, t(message[next.status], { name: next.name }));
  }

  async function appoint(yard: AdminYard, username: string) {
    const response = await post('admin/yards/' + yard.id + '/admins', { username });
    changed((await response.json()) as AdminYard, t('appointed', { name: username }));
  }
  async function dismiss(yard: AdminYard, person: Person) {
    const response = await post('admin/yards/' + yard.id + '/admins/' + person.id, {}, 'DELETE');
    changed((await response.json()) as AdminYard, t('dismissed', { name: person.name }), () =>
      appoint(yard, person.username),
    );
  }

  const narrowed = filter !== 'ALL' || !!desk.search;
  return (
    <>
      <Desk
        desk={desk}
        heading={t('section.yards')}
        action={
          <Link className="public-action" href="/yards?new=1">
            <Plus />
            {start('create')}
          </Link>
        }
        searchLabel={t('searchYards')}
        filters={
          <div className="desk-filters" role="group" aria-label={t('filter')}>
            {filters.map((name) => (
              <button key={name} aria-pressed={name === filter} onClick={() => show(name)}>
                {t(`filterBy.${name}`)}
                {name === 'NO_ADMIN' && !!summary?.withoutAdmin && ' ' + summary.withoutAdmin}
              </button>
            ))}
          </div>
        }
        row={(yard) => <YardSummary yard={yard} />}
        empty={<p className="desk-note">{t('noYards')}</p>}
        narrowed={narrowed}
        clear={() => {
          desk.setText('');
          show('ALL');
        }}
        backLabel={t('section.yards')}
        news={news}
        setNews={setNews}
      >
        {(yard) => (
          <YardRecord
            yard={yard}
            work={work}
            ask={(what) => setAsked({ yard, what })}
            decide={(decision) => void work.run(yard.id, () => decideOn(yard, decision))}
            dismiss={(person) => void work.run(yard.id, () => dismiss(yard, person))}
          />
        )}
      </Desk>
      {asked?.what === 'decline' && (
        <DeclineDialog yard={asked.yard} close={() => setAsked(null)} declined={(next) => decided(asked.yard, next)} />
      )}
      {asked?.what === 'appoint' && (
        <AppointDialog
          yard={asked.yard}
          close={() => setAsked(null)}
          appointed={(next, username) =>
            changed(
              next,
              t('appointed', { name: next.admins.find((one) => one.username === username)?.name ?? username }),
            )
          }
        />
      )}
      {asked?.what === 'place' && (
        <PlaceDialog
          yardId={asked.yard.id}
          close={() => setAsked(null)}
          saved={() =>
            void work.run(asked.yard.id, async () => {
              const next = await readRecord<AdminYard>('admin/yards', asked.yard.id);
              if (next) changed(next, t('placeSaved', { name: next.name }));
            })
          }
        />
      )}
      {asked?.what === 'delete' && (
        <DeleteDialog
          title={t('deleteYardTitle')}
          path={'admin/yards/' + asked.yard.id}
          identity={
            <YardRow yard={asked.yard}>
              <Admins yard={asked.yard} />
            </YardRow>
          }
          warning={t('deleteYardWarning')}
          close={() => setAsked(null)}
          deleted={() => {
            desk.leave(asked.yard.id, 'list');
            recount();
            setNews({ text: t('deleted', { name: asked.yard.name }) });
          }}
        />
      )}
    </>
  );
}

/** Who administers the yard. Their sign-in is there too, as names repeat. */
function Admins({ yard }: { yard: AdminYard }) {
  const t = useTranslations('admin');
  return yard.admins.length ? (
    <small>{yard.admins.map(({ name, username }) => `${name}, ${username}`).join('; ')}</small>
  ) : (
    <small className="danger">{t('withoutAdmin')}</small>
  );
}

function YardSummary({ yard }: { yard: AdminYard }) {
  const t = useTranslations('admin');
  const review = useTranslations('review');
  return (
    <YardRow yard={yard}>
      <Admins yard={yard} />
      <small>
        {t('memberCount', { count: yard.members })}
        {yard.status !== 'APPROVED' && '. ' + review(`badge.${yard.status}`)}
      </small>
    </YardRow>
  );
}

function YardRecord({
  yard,
  work,
  ask,
  decide,
  dismiss,
}: {
  yard: AdminYard;
  work: ReturnType<typeof useWork>;
  ask: (what: Ask) => void;
  decide: (decision: YardDecision) => void;
  dismiss: (person: Person) => void;
}) {
  const t = useTranslations('admin');
  const review = useTranslations('review');
  const day = useDay();
  const busy = work.busy(yard.id);
  const failure = work.failure(yard.id);
  return (
    <article className="record">
      <h2 tabIndex={-1}>{yard.name}</h2>
      <div className="record-actions">
        <Link className="public-action primary" href={'/yards/' + yard.id}>
          {t('openMap')}
        </Link>
        <Link className="public-action" href={'/yards/' + yard.id + '/edit'}>
          {t('editPlan')}
        </Link>
      </div>
      <YardPlan yard={yard} />
      <div className="record-rest">
        {failure && <p role="alert">{t(`error.${failure}`)}</p>}
        <dl className="record-facts">
          <Fact name={t('fact.state')}>
            {review(`badge.${yard.status}`)}
            {yard.decidedAt && yard.status !== 'PENDING' && <small>{day(yard.decidedAt, true)}</small>}
            {yard.note && <small>{t('reasonWas', { reason: yard.note })}</small>}
            <span className="fact-actions">
              {yard.status !== 'APPROVED' && (
                <button className="text-btn" disabled={busy} onClick={() => decide({ status: 'APPROVED', note: null })}>
                  {t('approve')}
                </button>
              )}
              {yard.status === 'PENDING' ? (
                <button className="text-btn" disabled={busy} aria-haspopup="dialog" onClick={() => ask('decline')}>
                  {t('decline')}
                </button>
              ) : (
                <button className="text-btn" disabled={busy} onClick={() => decide({ status: 'PENDING', note: null })}>
                  {t('takeBack')}
                </button>
              )}
            </span>
          </Fact>
          <Fact name={t('fact.address')}>
            {yard.address ?? t('noAddress')}
            <span className="fact-actions">
              <button className="text-btn" aria-haspopup="dialog" onClick={() => ask('place')}>
                {t('changePlace')}
              </button>
            </span>
          </Fact>
          <CreatorFact yard={yard} />
          <PlanFact yard={yard} />
          <Fact name={t('fact.members')}>{t('memberCount', { count: yard.members })}</Fact>
        </dl>
        <section>
          <div className="desk-head">
            <h3>{t('yardAdmins')}</h3>
            <button className="outline-btn" aria-haspopup="dialog" disabled={busy} onClick={() => ask('appoint')}>
              {t('appointMore')}
            </button>
          </div>
          {yard.admins.length ? (
            <ul className="people">
              {yard.admins.map((person) => (
                <li key={person.id}>
                  <Avatar name={person.name} />
                  <Link className="person" href={'/admin/users?id=' + person.id}>
                    {person.name}
                    <small>{person.username}</small>
                  </Link>
                  <button
                    className="text-btn"
                    disabled={busy}
                    aria-label={t('dismissOne', { name: person.name })}
                    onClick={() => dismiss(person)}
                  >
                    {t('dismiss')}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="danger">{t('withoutAdminHint')}</p>
          )}
        </section>
        <div className="record-end">
          <button className="text-btn delete" aria-haspopup="dialog" disabled={busy} onClick={() => ask('delete')}>
            {t('deleteYard')}
          </button>
        </div>
      </div>
    </article>
  );
}
