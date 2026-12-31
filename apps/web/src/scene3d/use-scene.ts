import { useEffect, useState } from 'react';
import type { YardScene } from '@spgs/yard';
import type { YardSceneState } from '@spgs/shared';

/** How the yard looks. A yard without a scene, or a failed request, gets the plain look. */
export function useScene(yardId: string) {
  const [scene, setScene] = useState<YardScene | null>(null);
  useEffect(() => {
    const abort = new AbortController();
    fetch(`/api/yards/${encodeURIComponent(yardId)}/scene`, { cache: 'no-store', signal: abort.signal })
      .then((response) => (response.ok ? (response.json() as Promise<YardSceneState>) : null))
      .then((state) => setScene(state?.scene ?? null))
      .catch(() => {});
    return () => abort.abort();
  }, [yardId]);
  return scene;
}
