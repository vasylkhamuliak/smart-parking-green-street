'use client';
import { useEffect, useRef, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Turns } from './Turns';
import type { ParkingError } from './use-parking';
import type { Series } from './use-series';

/** The panel while cars are placed one after another: how many, the way to correct the last one, and the end. */
export function SeriesPanel({
  series,
  error,
  switcher,
  done,
}: {
  series: Series;
  error: ParkingError | null;
  switcher: ReactNode;
  done: () => void;
}) {
  const t = useTranslations('parking');
  const idle = !series.count || series.saving;
  // The button that opened the mode is gone, so the keyboard continues from the count.
  const count = useRef<HTMLParagraphElement>(null);
  useEffect(() => count.current?.focus(), []);
  return (
    <>
      <div className="placement-status">
        <p className="series-count" role="status" tabIndex={-1} ref={count}>
          {t('seriesCount', { n: series.count })}
        </p>
        {switcher}
      </div>
      {/* The line keeps its height, so that the map does not move between two taps. */}
      {error ? (
        <p className="series-note" key="error" role="alert">
          {t(error)}
        </p>
      ) : (
        <p className="series-note" key="hint">
          {t(series.saving ? 'seriesSaving' : 'seriesHint')}
        </p>
      )}
      <Turns disabled={idle} turn={series.turn} />
      <div className="row">
        <button className="outline-btn series-undo" disabled={idle} onClick={series.undo}>
          {t('seriesUndo')}
        </button>
        <div className="spacer" />
        <button className="primary" onClick={done}>
          {t('seriesDone')}
        </button>
      </div>
    </>
  );
}
