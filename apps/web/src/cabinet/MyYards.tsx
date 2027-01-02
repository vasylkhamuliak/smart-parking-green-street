'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Plus, Search } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { Account, OwnRequest, OwnYard, OwnYards } from '@spgs/shared';
import { mainYard, openingYard } from '../editor/opening-yard';
import { PlanPicture } from '../parking/PlanPicture';
import { useAge } from '../parking/sheets';
import { Cabinet } from './Cabinet';
import { LeaveDialog } from './LeaveDialog';
import { Failed } from './SignedIn';
import { useLoad } from './use-load';
import { useSend } from './use-send';

/** An application on the home screen of a phone starts at the map, also by the address it was once saved with. */
const launched = () => matchMedia('(display-mode: standalone)').matches && history.length === 1;

export function MyYards() {
  return <Cabinet section="yards">{(account) => <Yards account={account} />}</Cabinet>;
}

const freeOf = (yard: OwnYard) => yard.spaces.filter((state) => state === 'free').length;

function Yards({ account }: { account: Account }) {
  const t = useTranslations('cabinet');
  const app = useTranslations('app');
  const access = useTranslations('access');
  const { data, failure, reload } = useLoad<OwnYards>('account/yards');
  const { busy, error, send } = useSend();
  const [leaving, setLeaving] = useState<OwnYard | null>(null);
  const [news, setNews] = useState('');

  useEffect(() => {
    if (!launched()) return;
    // Only to a yard. Without one /open leads back here.
    void openingYard(account.id)
      .catch(() => null)
      .then((yard) => yard && location.replace('/yards/' + encodeURIComponent(yard)));
  }, [account.id]);

  if (!data) return failure ? <Failed text={t('yardsFailed')} retry={reload} /> : <p role="status">{app('loading')}</p>;
  const main = mainYard(data.items, account.id);
  const others = data.items.filter((yard) => yard !== main);

  async function cancel(request: OwnRequest) {
    if (await send('account/requests/' + request.yardId, {}, 'DELETE')) {
      setNews(t('requestCancelled', { name: request.name }));
    }
    // Also after a refusal: the administrator may have decided in the meantime.
    reload();
  }

  return (
    <>
      <p role="status" className="cabinet-news">
        {news}
      </p>
      {failure && <Failed text={t('yardsFailed')} retry={reload} />}
      {main ? (
        <MainYard yard={main} now={data.now} leave={() => setLeaving(main)} />
      ) : data.requests.length ? (
        <header className="cabinet-head">
          <h1>{t('waitingTitle')}</h1>
          <p>{t('waitingHint')}</p>
        </header>
      ) : (
        <FirstVisit />
      )}
      {(main || data.requests.length > 0) && (
        <section className="cabinet-group">
          <div className="desk-head">
            <h2>{t(others.length || (main && data.requests.length) ? 'others' : main ? 'oneMore' : 'requests')}</h2>
            <div className="cabinet-actions">
              <Link className="public-action" href="/yards/find">
                <Search />
                {t('find')}
              </Link>
              <Link className="public-action" href="/yards/new">
                <Plus />
                {t('create')}
              </Link>
            </div>
          </div>
          {error && <p role="alert">{access(error)}</p>}
          <ul className="people">
            {others.map((yard) => (
              <li key={yard.id}>
                <PlanPicture sketch={yard.sketch} now={yard} />
                <span className="person">
                  {yard.name}
                  <small>{yard.address}</small>
                  <State yard={yard} />
                </span>
                <div className="cabinet-actions">
                  <button className="text-btn" aria-haspopup="dialog" onClick={() => setLeaving(yard)}>
                    {t('leave')}
                  </button>
                  <Link
                    className="public-action"
                    href={'/yards/' + yard.id}
                    aria-label={t('openOne', { name: yard.name })}
                  >
                    {t('open')}
                  </Link>
                </div>
              </li>
            ))}
            {data.requests.map((request) => (
              <li key={request.yardId}>
                <span className="person">
                  {request.name}
                  <small>{request.address}</small>
                  <small>{t(`request.${request.state}`)}</small>
                </span>
                {request.state === 'waiting' && (
                  <button
                    className="outline-btn"
                    disabled={busy}
                    aria-label={t('cancelOne', { name: request.name })}
                    onClick={() => void cancel(request)}
                  >
                    {t('cancelRequest')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {leaving && (
        <LeaveDialog
          yard={leaving}
          close={() => setLeaving(null)}
          left={() => {
            setLeaving((now) => (now === leaving ? null : now));
            setNews(t('left', { name: leaving.name }));
            reload();
          }}
        />
      )}
    </>
  );
}

/** What matters about a yard in one line: the review while it lasts, otherwise the free spaces. */
function State({ yard }: { yard: OwnYard }) {
  const t = useTranslations('cabinet');
  const review = useTranslations('review');
  if (yard.review !== 'APPROVED') return <small>{review(`badge.${yard.review}`)}</small>;
  if (!yard.spaces.length) return null;
  return <small>{t('free', { free: freeOf(yard), total: yard.spaces.length })}</small>;
}

function MainYard({ yard, now, leave }: { yard: OwnYard; now: string; leave: () => void }) {
  const t = useTranslations('cabinet');
  const review = useTranslations('review');
  const parking = useTranslations('parking');
  const age = useAge(Date.parse(now));
  const free = freeOf(yard);
  return (
    <article className="main-yard">
      <PlanPicture sketch={yard.sketch} now={yard} label={t('planOf', { name: yard.name })} />
      <div className="main-yard-facts">
        <h1>{yard.name}</h1>
        {yard.address && <p>{yard.address}</p>}
        {yard.review !== 'APPROVED' && <p>{review(`badge.${yard.review}`)}</p>}
        {yard.spaces.length > 0 && (
          <p className="free-total">
            <strong>{free}</strong> {parking('freeCount', { free, total: yard.spaces.length })}
          </p>
        )}
        {yard.own.map((car) => (
          <p key={car.id} className="own-mark">
            {car.space ? t('carAt', { car: car.label ?? '', space: car.space }) : t('carIn', { car: car.label ?? '' })}
            <small>{car.fresh ? t('confirmed', { age: age(car.confirmedAt) }) : parking('stale')}</small>
          </p>
        ))}
        <div className="cabinet-actions">
          <Link className="public-action primary" href={'/yards/' + yard.id}>
            {t('openMap')}
          </Link>
          {yard.role === 'ADMIN' && (
            <Link className="public-action" href={`/yards/${yard.id}/manage`}>
              {t('manage')}
              {yard.pending > 0 && <b className="count">{yard.pending}</b>}
            </Link>
          )}
        </div>
        <button className="text-btn" aria-haspopup="dialog" onClick={leave}>
          {t('leave')}
        </button>
      </div>
    </article>
  );
}

/** Nobody is anywhere yet. Finding a yard comes first: most people join one that exists. */
function FirstVisit() {
  const t = useTranslations('cabinet');
  const access = useTranslations('access');
  return (
    <div className="first-visit">
      <h1>{t('firstTitle')}</h1>
      <p>{t('firstHint')}</p>
      <div className="cabinet-actions">
        <Link className="public-action primary" href="/yards/find">
          <Search />
          {t('find')}
        </Link>
        <Link className="public-action" href="/register?invited=1">
          {access('haveInvite')}
        </Link>
      </div>
      <p>
        {t.rich('firstOther', {
          create: (text) => <Link href="/yards/new">{text}</Link>,
          demo: (text) => <Link href="/demo">{text}</Link>,
        })}
      </p>
    </div>
  );
}
