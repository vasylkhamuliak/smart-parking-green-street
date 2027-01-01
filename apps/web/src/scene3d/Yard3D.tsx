'use client';
import { useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';
import type { View } from './yard';
import type { Controller, PointAt } from './renderer';

interface Props extends View {
  /** Turns the camera back to the plan and then calls onLeft. */
  leaving: boolean;
  onReady: () => void;
  onLeft: () => void;
  onFailure: (reason: 'webgl' | 'failed') => void;
  /** Without it the view is for looking only. */
  onTap?: ((pointAt: PointAt) => void) | undefined;
}

export function Yard3D({ yard, scene, cars, free, ghost, leaving, onReady, onLeft, onFailure, onTap }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const t = useTranslations('scene3d');
  const controller = useRef<Controller>(null);
  const view = useRef<View>({ yard, scene, cars, free, ghost: ghost ?? null });
  // The renderer is mounted once, so it reads the latest handler from here.
  const tap = useRef(onTap);
  useEffect(() => {
    tap.current = onTap;
  }, [onTap]);

  useEffect(() => {
    view.current = { yard, scene, cars, free, ghost: ghost ?? null };
    controller.current?.update(view.current);
  }, [yard, scene, cars, free, ghost]);

  useEffect(() => {
    const canvas = ref.current!;
    let cancelled = false;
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
      if (!cancelled)
        controller.current = mount(canvas, context, view.current, assets, onReady, fail, (pointAt) =>
          tap.current?.(pointAt),
        );
    }
    void start().catch(fail);
    return () => {
      cancelled = true;
      controller.current?.dispose();
      controller.current = null;
    };
  }, [onReady, onFailure]);

  useEffect(() => {
    if (leaving) controller.current?.leave(onLeft);
  }, [leaving, onLeft]);

  return <canvas className="yard3d" tabIndex={0} aria-label={t('help')} ref={ref} />;
}
