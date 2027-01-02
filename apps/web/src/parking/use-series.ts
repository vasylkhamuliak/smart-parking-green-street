import { useRef, useState } from 'react';
import { CAR_SIZES, carsOverlap, vehicleFootprint, type Placement, type Polygon } from '@spgs/yard';
import type { ParkingMark, ParkingState } from '@spgs/shared';

/** One change of the yard. `done` runs when the server accepts it. */
type Run = (path: string, body: object, done: () => void) => Promise<unknown>;
/** Reads the yard again. null when that fails. */
type Refresh = () => Promise<ParkingState | null>;

/** The state of the yard says what came of a change of the row, so nothing waits for its acceptance. */
const done = () => {};

/** Unnamed cars stored one after another by a yard administrator: what this row added, and taking it back. */
export function useSeries(marks: ParkingMark[], run: Run, refresh: Refresh) {
  /**
   * The cars of the row, in the order of the taps. A car counts while it is among the marks, so a refused or a
   * still unsaved one does not, and one that was stored although its answer was lost does.
   */
  const [tapped, setTapped] = useState<string[]>([]);
  const [saving, setSaving] = useState(0);
  const pending = useRef<Polygon[]>([]);
  const standing = tapped.flatMap((id) => marks.find((mark) => mark.id === id) ?? []);
  const last = standing.at(-1);

  async function send(change: () => Promise<unknown>) {
    setSaving((count) => count + 1);
    try {
      await change();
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
    setTapped((ids) => [...ids, id]);
    void send(() => run('parking', body, done)).finally(() => {
      pending.current = pending.current.filter((other) => other !== shape);
    });
  }

  function undo() {
    if (last) void send(() => run(`parking/${last.id}/leave`, {}, done));
  }

  /** Turns the last car, for one that stands off the marked spaces. */
  function turn(degrees: number) {
    if (!last) return;
    const { id } = last;
    void send(async () => {
      // Another administrator may have moved the car since this screen last looked: it is turned where it is now.
      const mark = (await refresh())?.marks.find((item) => item.id === id);
      if (!mark) return;
      const body = { ...mark.center, headingDeg: (mark.headingDeg + degrees) % 360 };
      await run(`parking/${id}/move`, body, done);
    });
  }

  return {
    count: standing.length,
    saving: saving > 0,
    /** Of the last car, which the next one off the spaces most likely shares. */
    heading: last?.headingDeg,
    store,
    undo,
    turn,
    reset: () => setTapped([]),
  };
}
export type Series = ReturnType<typeof useSeries>;
