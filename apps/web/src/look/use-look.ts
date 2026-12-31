'use client';
import { useEffect, useState } from 'react';
import type { PhotoPlacement, YardPhoto, YardPhotoState, YardSceneState } from '@spgs/shared';
import type { Point, YardScene } from '@spgs/yard';
import { post } from '../editor/access-client';

/** The scene and the photo of a stored yard, for its administrator. An empty id loads nothing. */
export function useLook(yardId: string) {
  const [scene, setScene] = useState<YardScene | null>(null);
  /** An imported scene that is shown and not stored yet. */
  const [draft, setDraft] = useState<YardScene | null>(null);
  const [photo, setPhoto] = useState<YardPhoto | null>(null);
  /** The points marked on the photo to set its scale, or null outside that task. */
  const [measure, setMeasure] = useState<Point[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const base = `yards/${encodeURIComponent(yardId)}/`;

  useEffect(() => {
    if (!yardId) return;
    const abort = new AbortController();
    const read = <T>(path: string) =>
      fetch(`/api/yards/${encodeURIComponent(yardId)}/${path}`, { cache: 'no-store', signal: abort.signal }).then(
        (response) => (response.ok ? (response.json() as Promise<T>) : Promise.reject()),
      );
    Promise.all([read<YardSceneState>('scene'), read<YardPhotoState>('photo')])
      .then(([stored, under]) => {
        setScene(stored.scene);
        setPhoto(under.photo);
      })
      .catch(() => !abort.signal.aborted && setFailed(true));
    return () => abort.abort();
  }, [yardId]);

  async function send<T>(path: string, body: object, method: 'PUT' | 'DELETE', done: (state: T) => void) {
    setBusy(true);
    setFailed(false);
    try {
      done(await (await post(base + path, body, method)).json());
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  const keepScene = (state: YardSceneState) => {
    setScene(state.scene);
    setDraft(null);
  };
  const keepPhoto = (state: YardPhotoState) => setPhoto(state.photo);

  return {
    scene,
    draft,
    photo,
    measure,
    failed,
    busy,
    setDraft,
    setMeasure,
    storeDraft: () => send('scene', { scene: draft }, 'PUT', keepScene),
    removeScene: () => send('scene', {}, 'DELETE', keepScene),
    storePhoto: (placement: PhotoPlacement, image?: string) =>
      send('photo', { placement, ...(image && { image }) }, 'PUT', keepPhoto),
    removePhoto: () => send('photo', {}, 'DELETE', keepPhoto),
  };
}
export type Look = ReturnType<typeof useLook>;
