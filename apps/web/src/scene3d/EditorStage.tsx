'use client';
import { useMemo, type ReactNode } from 'react';
import { parseYardScene, type YardDocument, type YardScene } from '@spgs/yard';
import fixture from '@spgs/yard/demo-scene.json';
import { Stage } from './Stage';

const parsed = parseYardScene(fixture);
/** The guest demo stores nothing, so its look comes with the application. */
export const demoScene = parsed.ok ? parsed.scene : null;

/** The drawing of the editor with the 3D view of the same yard and its cars. */
export function EditorStage({
  doc,
  scene,
  children,
}: {
  doc: YardDocument;
  scene: YardScene | null;
  children: ReactNode;
}) {
  const cars = useMemo(() => {
    const { vehicles = [], positions = [] } = doc.snapshot ?? {};
    return positions.flatMap((position) => {
      const car = vehicles.find((v) => v.id === position.vehicleId);
      return car ? [{ ...car, ...position }] : [];
    });
  }, [doc.snapshot]);
  return (
    <Stage yard={doc.yard} scene={scene} cars={cars} free={[]}>
      {children}
    </Stage>
  );
}
