import { useRef, useState } from 'react';
import { CAR_SIZES, carsOverlap, vehicleFootprint, type Placement, type Polygon } from '@spgs/yard';
import type { ParkingMark } from '@spgs/shared';

/** One change of the yard. `done` runs when the server accepts it. */
type Run = (path: string, body: object, done: () => void) => Promise<unknown>;

/** Unnamed cars stored one after another by a yard administrator: what this row added, and taking it back. */
export function useSeries(marks: ParkingMark[], run: Run) {
  const [added, setAdded] = useState<string[]>([]);
  const [saving, setSaving] = useState(0);
  const pending = useRef<Polygon[]>([]);
  // Someone else may have taken a car of the row away meanwhile.
  const standing = added.filter((id) => marks.some((mark) => mark.id === id));
  const last = marks.find((mark) => mark.id === standing.at(-1));

  async function send(path: string, body: object, done: () => void) {
    setSaving((count) => count + 1);
    try {
      await run(path, body, done);
    } finally {
      setSaving((count) => count - 1);
    }
  }

  function store({ center, headingDeg }: Placement) {
    const shape = vehicleFootprint(CAR_SIZES.medium, { center, headingDeg });
    // A second tap on a place that is still being saved means the same car.
    if (pending.current.some((other) => carsOverlap(shape, other))) return;
    pending.current.push(shape);
    const id = crypto.randomUUID();
    const body = { id, carId: null, x: center.x, y: center.y, headingDeg };
    void send('parking', body, () => setAdded((ids) => [...ids, id])).finally(() => {
      pending.current = pending.current.filter((other) => other !== shape);
    });
  }

  function undo() {
    if (!last) return;
    const { id } = last;
    void send(`parking/${id}/leave`, {}, () => setAdded((ids) => ids.filter((other) => other !== id)));
  }

  /** Turns the last car, for one that stands off the marked spaces. */
  function turn(degrees: number) {
    if (!last) return;
    const body = { ...last.center, headingDeg: (last.headingDeg + degrees) % 360 };
    void send(`parking/${last.id}/move`, body, () => {});
  }

  return {
    count: standing.length,
    saving: saving > 0,
    /** Of the last car, which the next one off the spaces most likely shares. */
    heading: last?.headingDeg,
    store,
    undo,
    turn,
    reset: () => setAdded([]),
  };
}
export type Series = ReturnType<typeof useSeries>;
