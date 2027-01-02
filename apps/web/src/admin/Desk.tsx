'use client';
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { ChevronLeft, Search, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { adminFailure, type Failure } from './failure';
import type { DeskState } from './use-desk';

export interface News {
  text: string;
  undo?: () => Promise<void>;
}

interface Props<T extends { id: string }> {
  desk: DeskState<T>;
  heading: string;
  /** The action of the whole list, beside its heading. */
  action?: ReactNode;
  searchLabel?: string;
  filters?: ReactNode;
  row: (record: T) => ReactNode;
  /** What an empty list says when nothing narrows it. */
  empty: ReactNode;
  /** Whether a filter or a search narrows the list, and how to drop it. */
  narrowed?: boolean;
  clear?: () => void;
  backLabel: string;
  news: News | null;
  setNews: (news: News | null) => void;
  children: (record: T) => ReactNode;
}

/** The screen of one section: a list, and the open record beside it or, on a phone, instead of it. */
export function Desk<T extends { id: string }>(props: Props<T>) {
  const { desk, heading, action, searchLabel, filters, row, empty, narrowed, clear, backLabel } = props;
  const t = useTranslations('admin');
  const app = useTranslations('app');
  const { list, openId, record } = desk;
  const pane = useRef<HTMLDivElement>(null);
  const rows = useRef<HTMLDivElement>(null);
  const ready = !!list.items;

  // The place in the list from before a visit to a map, once its rows are back.
  const top = useRef(desk.top);
  useLayoutEffect(() => {
    if (ready) rows.current?.scrollTo({ top: top.current });
  }, [ready]);

  /** Focus follows the person: to the record that opened, or to the row they came from. */
  const visited = useRef<{ id: string; index: number } | null>(null);
  const recordId = record?.id;
  const index = list.items?.findIndex(({ id }) => id === openId) ?? -1;
  const shown = useRef(recordId);
  useEffect(() => {
    const same = shown.current === recordId;
    shown.current = recordId;
    if (openId && openId === recordId && openId !== visited.current?.id) {
      visited.current = { id: openId, index };
      // Typing in the record that is open by default puts it in the address. The person is already there.
      if (same && pane.current?.contains(document.activeElement)) return;
      pane.current?.scrollTo({ top: 0 });
      pane.current?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
    }
    if (!openId && visited.current) {
      // A deleted row leaves its place to the next one.
      const links = [...(rows.current?.querySelectorAll<HTMLElement>('.desk-rows a') ?? [])];
      const { id, index } = visited.current;
      visited.current = null;
      const link = links.find((row) => row.dataset.id === id) ?? links[Math.min(index, links.length - 1)];
      (link ?? rows.current?.querySelector<HTMLElement>('h1'))?.focus({ preventScroll: !!link });
    }
  }, [index, openId, recordId]);

  function choose(event: MouseEvent, id: string) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    desk.open(id);
  }

  return (
    <section className="page desk" data-open={openId ? '' : undefined}>
      <div ref={rows} className="desk-list" onScroll={(event) => desk.keepTop(event.currentTarget.scrollTop)}>
        <div className="desk-head">
          <h1 tabIndex={-1}>{heading}</h1>
          {action}
        </div>
        {searchLabel && (
          <label className="field">
            {searchLabel}
            <span className="search">
              <Search />
              <input
                type="search"
                value={desk.text}
                maxLength={100}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                onChange={(event) => desk.setText(event.target.value)}
              />
            </span>
          </label>
        )}
        {filters}
        <div aria-busy={list.loading}>
          {/* Always present, so a screen reader hears the count change. */}
          <p role="status" className="desk-found">
            {list.items && list.settled && narrowed
              ? list.total
                ? t('found', { count: list.total })
                : t('nothing')
              : !list.items && list.loading
                ? app('loading')
                : ''}
            {list.items && list.settled && narrowed && (
              <button type="button" className="text-btn" onClick={clear}>
                {t('clear')}
              </button>
            )}
          </p>
          {list.items && !list.items.length && !narrowed && !list.hasMore && list.settled && empty}
          <ul className="desk-rows">
            {list.items?.map((item) => (
              <li key={item.id}>
                <a
                  href={'?id=' + item.id}
                  data-id={item.id}
                  aria-current={item.id === recordId ? 'true' : undefined}
                  onClick={(event) => choose(event, item.id)}
                >
                  {row(item)}
                </a>
              </li>
            ))}
          </ul>
          {list.failed && (
            <div className="desk-note">
              <p role="alert">{t('listFailed')}</p>
              <button className="outline-btn" onClick={list.items?.length ? list.more : list.reload}>
                {app('retry')}
              </button>
            </div>
          )}
          {list.hasMore && !list.failed && (
            <button className="outline-btn desk-more" disabled={list.loading} onClick={list.more}>
              {t('more')}
            </button>
          )}
        </div>
      </div>
      <NewsStrip key={props.news?.text} news={props.news} close={() => props.setNews(null)} />
      <div ref={pane} className="desk-record">
        <a
          className="desk-back"
          href={location.pathname}
          onClick={(event) => {
            event.preventDefault();
            desk.back();
          }}
        >
          <ChevronLeft />
          {backLabel}
        </a>
        {record ? (
          props.children(record)
        ) : desk.missing ? (
          <p role="status">{t('missing')}</p>
        ) : desk.singleFailed ? (
          <div className="desk-note">
            <p role="alert">{t('recordFailed')}</p>
            <button className="outline-btn" onClick={desk.retrySingle}>
              {app('retry')}
            </button>
          </div>
        ) : (
          openId && <p role="status">{app('loading')}</p>
        )}
      </div>
    </section>
  );
}

/** What the last action did, and the way to take it back. */
function NewsStrip({ news, close }: { news: News | null; close: () => void }) {
  const t = useTranslations('admin');
  const app = useTranslations('app');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  async function undo(action: () => Promise<void>) {
    setBusy(true);
    setFailure(null);
    try {
      await action();
    } catch (error) {
      setFailure(adminFailure(error));
      setBusy(false);
    }
  }
  return (
    <div className={'desk-news' + (news ? '' : ' idle')}>
      <p role="status">{news?.text}</p>
      {failure && <p role="alert">{t(`error.${failure}`)}</p>}
      {news?.undo && (
        <button disabled={busy} onClick={() => void undo(news.undo!)}>
          {t('undo')}
        </button>
      )}
      {news && (
        <button aria-label={app('close')} disabled={busy} onClick={close}>
          <X />
        </button>
      )}
    </div>
  );
}
