import { useCallback, useMemo } from 'react';
import { parseYardScene, type YardDocument } from '@spgs/yard';
import fixture from '@spgs/yard/demo-scene.json';
import { Yard3D } from './Yard3D';

const parsed = parseYardScene(fixture);
export type Mode = 'plan' | 'loading' | 'ready' | 'webgl' | 'failed';

export function DemoScene({ doc, setMode }: { doc: YardDocument; setMode: (mode: Mode) => void }) {
  const cars = useMemo(() => {
    const { vehicles = [], positions = [] } = doc.snapshot ?? {};
    return positions.flatMap((position) => {
      const car = vehicles.find((v) => v.id === position.vehicleId);
      return car ? [{ ...car, ...position }] : [];
    });
  }, [doc.snapshot]);
  const ready = useCallback(() => setMode('ready'), [setMode]);
  return (
    <Yard3D yard={doc.yard} scene={parsed.ok ? parsed.scene : null} cars={cars} onReady={ready} onFailure={setMode} />
  );
}
