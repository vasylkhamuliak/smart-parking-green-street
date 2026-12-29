import { useRef, useState, type RefObject, type PointerEvent } from 'react';
import { snapPoint, type Point } from '@spgs/yard';
import { boundary, patchCar, points, translate, vehicle, type Target } from './objects';
import type { State, Send } from './state';
import { delta, distance, middle, screen, world, zoom, type View } from './view';

interface Drag {
  start: Point;
  anchor: Point;
  target: Target | null;
  rotate: boolean;
  pan: boolean;
  moved: boolean;
}
export function useGestures(
  state: State,
  send: Send,
  live: RefObject<View>,
  update: (v: View) => void,
  snap: number,
  place: (p: Point) => void,
) {
  const pointers = useRef(new Map<number, Point>());
  const drag = useRef<Drag | null>(null);
  const space = useRef(false);
  const [cursor, setCursor] = useState<Point | null>(null);
  const drawing = state.tool !== 'select' && state.tool !== 'pan';
  const relative = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  function down(e: PointerEvent<SVGSVGElement>) {
    if (e.button !== 0 && e.button !== 1) return;
    e.preventDefault();
    e.currentTarget.focus({ preventScroll: true });
    e.currentTarget.setPointerCapture(e.pointerId);
    const start = relative(e),
      view = live.current;
    pointers.current.set(e.pointerId, start);
    if (pointers.current.size > 1) {
      send({ type: 'cancel' });
      drag.current = null;
      setCursor(null);
      return;
    }
    const node = e.target as Element;
    const value = node.closest('[data-target]')?.getAttribute('data-target');
    const pan = space.current || e.button === 1 || state.tool === 'pan';
    let target: Target | null = value && !pan && !drawing ? JSON.parse(value) : null;
    // A larger SVG box would steal taps on the next car at overview scale.
    if (!target && !pan && !drawing && e.pointerType === 'touch') {
      let best = Infinity;
      for (const position of state.doc.snapshot?.positions ?? []) {
        const center = screen(view, position.center);
        const gap = distance(start, center);
        if (gap < best && Math.abs(center.x - start.x) <= 22 && Math.abs(center.y - start.y) <= 22) {
          target = { list: 'vehicles', id: position.vehicleId };
          best = gap;
        }
      }
    }
    drag.current = {
      start,
      anchor: world(view, start),
      target,
      rotate: !!node.closest('[data-rotate]'),
      pan,
      moved: false,
    };
    if (target) send({ type: 'select', target });
  }
  function move(e: PointerEvent<SVGSVGElement>) {
    const view = live.current,
      p = relative(e),
      active = pointers.current,
      d = drag.current;
    if (!active.has(e.pointerId)) {
      if (drawing) setCursor(snapPoint(world(view, p), snap));
      return;
    }
    const before = [...active.values()];
    active.set(e.pointerId, p);
    if (active.size === 2) {
      const [a, b] = before,
        [c, f] = [...active.values()];
      const old = distance(a!, b!);
      if (old > 0) update(zoom(view, middle(a!, b!), distance(c!, f!) / old, middle(c!, f!)));
      return;
    }
    if (!d || active.size !== 1) return;
    if (!d.moved && distance(p, d.start) < (e.pointerType === 'touch' ? 6 : 3)) return;
    d.moved = true;
    const t = d.target;
    if (t && (t.list !== 'boundary' || t.vertex !== undefined)) {
      const at = world(view, p);
      const diff = delta(at, d.anchor);
      send({
        type: 'preview',
        apply(doc) {
          const pose = vehicle(doc, t)?.position;
          if (d.rotate && pose) {
            const angle = (Math.atan2(at.x - pose.center.x, pose.center.y - at.y) * 180) / Math.PI;
            return patchCar(doc, t, {}, { headingDeg: Math.round(angle * 10) / 10 });
          }
          const origin = t.vertex !== undefined ? points(doc, t)[t.vertex]! : { x: 0, y: 0 };
          const offset = delta(snapPoint({ x: origin.x + diff.x, y: origin.y + diff.y }, snap), origin);
          return translate(doc, t, offset);
        },
      });
    } else if (d.pan || !drawing || e.pointerType === 'touch') {
      update({ ...view, x: p.x - d.anchor.x * view.scale, y: p.y - d.anchor.y * view.scale });
    } else setCursor(snapPoint(world(view, p), snap));
  }
  function up(e: PointerEvent<SVGSVGElement>) {
    if (!pointers.current.delete(e.pointerId)) return;
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (e.type !== 'pointerup') {
      send({ type: 'cancel' });
      return;
    }
    if (d.moved) {
      send({ type: 'commit' });
      return;
    }
    if (d.pan) return;
    if (drawing) {
      const view = live.current,
        p = relative(e),
        start = state.drawing[0];
      place(
        start && distance(screen(view, start), p) < (e.pointerType === 'touch' ? 22 : 11)
          ? start
          : snapPoint(world(view, p), snap),
      );
      setCursor(null);
    } else if (!d.target) send({ type: 'select', target: boundary });
  }
  return {
    cancelDrag() {
      if (!drag.current) return false;
      drag.current = null;
      send({ type: 'cancel' });
      return true;
    },
    space,
    cursor,
    setCursor,
    handlers: {
      onPointerDown: down,
      onPointerMove: move,
      onPointerUp: up,
      onPointerCancel: up,
      onLostPointerCapture: up,
      onPointerLeave: () => setCursor(null),
    },
  };
}
