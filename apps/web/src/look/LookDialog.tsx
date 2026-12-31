'use client';
import { useState, type ChangeEvent } from 'react';
import { useTranslations } from 'next-intl';
import { boundsOf, parseYardScene, scenePrompt, type Issue, type Yard } from '@spgs/yard';
import { Dialog } from '../editor/Dialogs';
import { shrink } from './photo';
import type { Look } from './use-look';

function download(name: string, text: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  link.download = name;
  link.click();
  URL.revokeObjectURL(link.href);
}

/** Everything about the look of one yard: its scene and the photo it is traced from. */
export function LookDialog({ look, yard, close }: { look: Look; yard: Yard; close: () => void }) {
  const t = useTranslations('look');
  const issueText = useTranslations('issues');
  const [errors, setErrors] = useState<Issue[]>([]);
  const [problem, setProblem] = useState<'json' | 'photo' | null>(null);
  const [copied, setCopied] = useState(false);
  const { scene, photo } = look;

  const choose = (read: (file: File) => Promise<void>) => (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    setErrors([]);
    setProblem(null);
    if (file) void read(file);
  };
  async function readScene(file: File) {
    let input: unknown;
    try {
      input = JSON.parse(await file.text());
    } catch {
      setProblem('json');
      return;
    }
    const result = parseYardScene(input, yard);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    look.setDraft(result.scene);
    close();
  }
  async function readPhoto(file: File) {
    try {
      const { image, width } = await shrink(file);
      const bounds = boundsOf(yard.boundary.vertices);
      const placement = { x: bounds.minX, y: bounds.minY, metresPerPixel: bounds.width / width, rotationDeg: 0 };
      await look.storePhoto(placement, image);
    } catch {
      setProblem('photo');
    }
  }
  async function copy() {
    await navigator.clipboard.writeText(scenePrompt(yard));
    setCopied(true);
  }

  return (
    <Dialog title={t('title')} close={close}>
      <h3>{t('scene')}</h3>
      <p>{t(scene ? 'sceneStored' : 'sceneNone')}</p>
      <label className="outline-btn file">
        {t('import')}
        <input type="file" accept=".json,application/json" onChange={choose(readScene)} />
      </label>
      {problem === 'json' && <p role="alert">{t('notJson')}</p>}
      {errors.length > 0 && (
        <ul className="look-errors" role="alert">
          {errors.slice(0, 8).map((error, i) => (
            <li key={i}>
              <code>{error.path || t('wholeFile')}</code> {issueText(error.code)}
            </li>
          ))}
        </ul>
      )}
      <div className="look-actions">
        <button className="outline-btn" onClick={() => void copy()}>
          {t(copied ? 'copied' : 'prompt')}
        </button>
        {scene && (
          <>
            <button className="outline-btn" onClick={() => download('yard-scene.json', JSON.stringify(scene, null, 2))}>
              {t('export')}
            </button>
            <button className="outline-btn delete" disabled={look.busy} onClick={() => void look.removeScene()}>
              {t('removeScene')}
            </button>
          </>
        )}
      </div>

      <h3>{t('photo')}</h3>
      <p>{t('photoNote')}</p>
      <label className="outline-btn file">
        {t(photo ? 'replacePhoto' : 'addPhoto')}
        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={choose(readPhoto)} />
      </label>
      {problem === 'photo' && <p role="alert">{t('photoFailed')}</p>}
      {photo && (
        <form
          className="look-actions"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            const value = (name: string) => Number(form.get(name));
            const placement = { ...photo.placement, x: value('x'), y: value('y'), rotationDeg: value('turn') };
            void look.storePhoto(placement);
          }}
          key={JSON.stringify(photo.placement)}
        >
          {(
            [
              ['x', photo.placement.x],
              ['y', photo.placement.y],
              ['turn', photo.placement.rotationDeg],
            ] as const
          ).map(([name, value]) => (
            <label key={name} className="field">
              {t(name)}
              <input name={name} type="number" step="any" defaultValue={Math.round(value * 100) / 100} />
            </label>
          ))}
          <button className="outline-btn" disabled={look.busy}>
            {t('move')}
          </button>
          <button
            type="button"
            className="outline-btn"
            onClick={() => {
              look.setMeasure([]);
              close();
            }}
          >
            {t('setScale')}
          </button>
          <button
            type="button"
            className="outline-btn delete"
            disabled={look.busy}
            onClick={() => void look.removePhoto()}
          >
            {t('removePhoto')}
          </button>
        </form>
      )}
      {look.failed && <p role="alert">{t('failed')}</p>}
    </Dialog>
  );
}
