'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { StatisticsMetric, YardStatistics } from '@spgs/shared';
import { Manage } from '../cabinet/Manage';
import { Failed } from '../cabinet/SignedIn';
import { toSignIn } from '../editor/access-client';

function todayInKyiv(): string {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: 'Europe/Kyiv',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const value = (name: string) => parts.find((part) => part.type === name)?.value;
  return `${value('year')}-${value('month')}-${value('day')}`;
}

export function StatisticsPage({ yardId }: { yardId: string }) {
  return (
    <Manage yardId={yardId} section="statistics">
      {({ yard }) => <Statistics yardId={yard.id} />}
    </Manage>
  );
}

function Statistics({ yardId }: { yardId: string }) {
  const t = useTranslations('statistics');
  const [day, setDay] = useState(todayInKyiv);
  const [result, setResult] = useState<YardStatistics | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [space, setSpace] = useState('');
  const [failure, setFailure] = useState<'forbidden' | 'failed' | null>(null);
  useEffect(() => {
    const abort = new AbortController();
    setResult(null);
    setFailure(null);
    void fetch(`/api/yards/${encodeURIComponent(yardId)}/statistics?day=${day}`, {
      cache: 'no-store',
      signal: abort.signal,
    })
      .then(async (response) => {
        if (response.status === 401) {
          toSignIn();
          return null;
        }
        if (response.status === 403 || response.status === 404) {
          setFailure('forbidden');
          return null;
        }
        if (!response.ok) throw Error('statistics');
        return response.json() as Promise<YardStatistics>;
      })
      .then((value) => {
        if (!abort.signal.aborted && value) setResult(value);
      })
      .catch(() => {
        if (!abort.signal.aborted) setFailure('failed');
      });
    return () => abort.abort();
  }, [yardId, day, attempt]);
  // An hour that has not begun says nothing yet, which is not the same as unknown.
  const hours = result?.hours.filter(({ start }) => Date.parse(start) <= Date.now()) ?? [];
  const spaces = Object.keys(result?.hours[0]?.spaces ?? {});
  const selected = spaces.includes(space) ? space : '';
  return (
    <section className="cabinet-group statistics">
      <h2>{t('title')}</h2>
      <p>{t('explanation')}</p>
      <div className="statistics-controls">
        <label>
          {t('day')}{' '}
          <input type="date" value={day} max={todayInKyiv()} onChange={(event) => setDay(event.target.value)} />
        </label>
        {spaces.length > 0 && (
          <label>
            {t('area')}{' '}
            <select value={selected} onChange={(event) => setSpace(event.target.value)}>
              <option value="">{t('yard')}</option>
              {spaces.map((item, index) => (
                <option key={item} value={item}>
                  {t('space', { number: index + 1 })}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {failure === 'forbidden' && <p role="alert">{t('forbidden')}</p>}
      {failure === 'failed' && <Failed text={t('failed')} retry={() => setAttempt((previous) => previous + 1)} />}
      {!failure && !result && <p role="status">{t('loading')}</p>}
      {result?.status === 'suppressed' && <p role="status">{t('suppressed')}</p>}
      {result?.status === 'unavailable' && <p role="status">{t('unavailable')}</p>}
      {result?.status === 'ok' && !hours.length && <p role="status">{t('notYet')}</p>}
      {result?.status === 'ok' && hours.length > 0 && (
        <>
          <p className="statistics-note">
            {t('timezone')}.{' '}
            {result.meanSessionMinutes === null
              ? t('noSessions')
              : t('sessionLength', { minutes: Math.round(result.meanSessionMinutes) })}
          </p>
          <div className="statistics-legend">
            <span className="statistics-known" />
            {t('observed')} <span className="statistics-missing" />
            {t('unknown')}
          </div>
          <div className="statistics-chart" role="list" aria-label={t('chart')}>
            {hours.map((hour) => {
              const value: StatisticsMetric = selected ? hour.spaces[selected]! : hour.yard;
              const label = `${hour.localHour} UTC${hour.offsetMinutes >= 0 ? '+' : ''}${hour.offsetMinutes / 60}`;
              return (
                <div className="statistics-hour" role="listitem" key={hour.start}>
                  <time dateTime={hour.start}>{label}</time>
                  <div
                    className="statistics-track"
                    aria-label={t('hourValue', {
                      hour: label,
                      observed: Math.round(value.occupiedMinutes),
                      unknown: Math.round(value.unknownMinutes),
                    })}
                  >
                    <span style={{ width: `${value.coverage * 100}%` }} />
                  </div>
                  <span className="statistics-value">
                    {Math.round(value.occupiedMinutes)} / {Math.round(value.unknownMinutes)} {t('minutes')}
                  </span>
                </div>
              );
            })}
          </div>
          <p className="statistics-note">{t('unknownMeaning')}</p>
        </>
      )}
    </section>
  );
}
