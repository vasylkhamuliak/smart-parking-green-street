'use client';
import { useTranslations } from 'next-intl';
import { rescale } from './photo';
import type { Look } from './use-look';

/** The task in progress: a preview to keep or drop, or the scale of the photo to set. */
export function LookBar({ look }: { look: Look }) {
  const t = useTranslations('look');
  const { draft, measure, photo } = look;
  if (measure && photo)
    return (
      <form
        className="look-bar floating"
        onSubmit={(event) => {
          event.preventDefault();
          const metres = Number(new FormData(event.currentTarget).get('metres'));
          const [a, b] = measure;
          if (!a || !b || !(metres > 0)) return;
          void look.storePhoto(rescale(photo.placement, [a, b], metres));
          look.setMeasure(null);
        }}
      >
        <span role="status">{t(measure.length < 2 ? 'twoPoints' : 'distance')}</span>
        {measure.length === 2 && (
          <>
            <input name="metres" type="number" step="any" min="0.1" max="1000" required aria-label={t('metres')} />
            <button className="primary">{t('apply')}</button>
          </>
        )}
        <button type="button" onClick={() => look.setMeasure(null)}>
          {t('cancel')}
        </button>
      </form>
    );
  if (!draft) return null;
  return (
    <div className="look-bar floating">
      <span role="status">{t(look.failed ? 'failed' : 'preview')}</span>
      <button className="primary" disabled={look.busy} onClick={() => void look.storeDraft()}>
        {t('keep')}
      </button>
      <button onClick={() => look.setDraft(null)}>{t('cancel')}</button>
    </div>
  );
}
