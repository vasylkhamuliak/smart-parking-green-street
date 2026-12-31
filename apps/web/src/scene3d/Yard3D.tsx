'use client';
import { useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';
import type { View } from './yard';

interface Props extends View {
  onReady: () => void;
  onFailure: (reason: 'webgl' | 'failed') => void;
}

export function Yard3D({ yard, scene, cars, onReady, onFailure }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const t = useTranslations('scene3d');
  useEffect(() => {
    const canvas = ref.current!;
    let cancelled = false;
    let dispose: (() => void) | undefined;
    function fail() {
      if (!cancelled) onFailure('failed');
    }
    async function start() {
      const context = canvas.getContext('webgl2', { antialias: true });
      if (!context) {
        onFailure('webgl');
        return;
      }
      const [{ mount }, { loadAssets }] = await Promise.all([import('./renderer'), import('./assets')]);
      const assets = await loadAssets();
      if (!cancelled) dispose = mount(canvas, context, { yard, scene, cars }, assets, onReady, fail);
    }
    void start().catch(fail);
    return () => {
      cancelled = true;
      dispose?.();
    };
  }, [yard, scene, cars, onReady, onFailure]);
  return <canvas className="yard3d" tabIndex={0} aria-label={t('help')} ref={ref} />;
}
