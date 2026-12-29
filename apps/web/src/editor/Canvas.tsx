import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react';
import { snapPoint, type Point } from '@spgs/yard';
import { Check, Magnet, Maximize, Minus, Plus, Undo2, X } from 'lucide-react';
import { create, footprint, kinds, points, type Target } from './objects';
import {
  center,
  distance,
  fit,
  format,
  middle,
  screen,
  step,
  world,
  zoom,
  type Look,
  type Size,
  type View,
} from './view';
import { useGestures } from './gestures';
import { coords } from './Symbols';
import { Scene } from './Scene';
import type { State, Send } from './state';

export interface Controls {
  jump: (t: Target) => void;
  finish: () => void;
  cancelDrag: () => boolean;
  snap: number;
}
interface Props {
  state: State;
  send: Send;
  look: Look;
  ref: Ref<Controls>;
  cancel: () => void;
}
export function Canvas({ state, send, look, ref, cancel }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const size = useRef<Size>({ width: 0, height: 0 });
  const [view, setView] = useState<View>({ x: 0, y: 0, scale: 20 });
  const live = useRef(view);
  const update = (next: View) => {
    live.current = next;
    setView(next);
  };
  const [magnet, setMagnet] = useState(true);
  const [polygon, setPolygon] = useState(false);
  const { tool, drawing, doc } = state;
  const outline = doc.yard.boundary.vertices;
  const initial = useRef(outline);
  const snap = magnet ? step(view.scale, 4) : 0;
  const scale = step(view.scale, 40);
  const scaleText =
    scale >= 1000
      ? format(scale / 1000) + ' км'
      : scale < 0.01
        ? format(scale * 1000) + ' мм'
        : scale < 1
          ? format(scale * 100) + ' см'
          : format(scale) + ' м';
  const kind = tool === 'select' || tool === 'pan' || tool === 'boundary' ? null : tool;
  const list = kind ? kinds[kind][0] : null;
  const region = list === 'obstacles' || list === 'parkingZones';
  const multi = tool === 'boundary' || list === 'barriers' || (region && polygon);
  const enough = drawing.length >= (list === 'barriers' ? 2 : 3);
  const reset = () => update(fit(outline.length ? outline : drawing, size.current));
  const magnify = (factor: number) => update(zoom(live.current, center(size.current), factor));
  function finish() {
    if (!enough || tool === 'select' || tool === 'pan') return;
    send({ type: 'edit', ...create(doc, tool, drawing) });
  }
  function place(p: Point) {
    if (tool === 'select' || tool === 'pan') return;
    if (!multi) {
      send({ type: 'edit', ...create(doc, tool, region && kind ? footprint(kind, p) : [p]) });
      return;
    }
    if (drawing[0] && distance(p, drawing[0]) < 1e-8) {
      finish();
      return;
    }
    const last = drawing.at(-1);
    if (last && distance(last, p) < 1e-8) return;
    send({ type: 'draw', drawing: [...drawing, p] });
  }
  const { handlers, cursor, setCursor, space, cancelDrag } = useGestures(state, send, live, update, snap, place);
  useImperativeHandle(ref, () => ({
    snap,
    finish,
    cancelDrag,
    jump(t) {
      const path = points(doc, t);
      const p = path[t.vertex ?? t.edge ?? -1];
      if (path.length) {
        const next = fit(path, size.current);
        const at = p ?? world(next, center(size.current));
        const scale = p ? Math.max(next.scale, view.scale) : next.scale;
        const c = center(size.current);
        if (window.matchMedia('(max-width:760px)').matches) c.y *= 0.62;
        update({ x: c.x - at.x * scale, y: c.y - at.y * scale, scale });
      }
      svg.current?.focus();
    },
  }));
  useLayoutEffect(() => {
    const node = svg.current!;
    function resize() {
      const { width, height } = node.getBoundingClientRect();
      const prev = size.current;
      size.current = { width, height };
      if (!prev.width) update(fit(initial.current, size.current));
      else update(zoom(live.current, center(prev), 1, center(size.current)));
    }
    const observer = new ResizeObserver(resize);
    observer.observe(node);
    resize();
    if (!initial.current.length) node.focus();
    function wheel(e: WheelEvent) {
      e.preventDefault();
      const r = node.getBoundingClientRect();
      const dy = e.deltaY * (e.deltaMode ? 16 : 1);
      update(
        zoom(
          live.current,
          { x: e.clientX - r.x, y: e.clientY - r.y },
          Math.exp(-dy * (e.ctrlKey ? 0.008 : 0.0018)),
        ),
      );
    }
    node.addEventListener('wheel', wheel, { passive: false });
    return () => {
      observer.disconnect();
      node.removeEventListener('wheel', wheel);
    };
  }, []);
  useEffect(() => {
    setCursor(null);
    setPolygon(false);
  }, [tool, setCursor]);
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.defaultPrevented && (e.target === document.body || e.target === svg.current)) {
        space.current = true;
        e.preventDefault();
      }
    };
    const release = () => {
      space.current = false;
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') release();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', release);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', release);
    };
  }, [space]);
  const last = drawing.at(-1);
  const marker = cursor ? screen(view, cursor) : null;
  const previous = drawing.at(-2);
  const mid = last && marker ? middle(screen(view, last), marker) : null;
  const measured = last && previous ? middle(screen(view, previous), screen(view, last)) : null;
  return (
    <section className="map" aria-label="Робоча область">
      <svg
        {...handlers}
        ref={svg}
        className={'canvas ' + (kind || multi ? 'drawing' : tool)}
        aria-label="Карта двору"
        role="application"
        tabIndex={0}
        onKeyDown={(e) => {
          if (!kind && !multi) return;
          const dirs: Record<string, Point> = {
            ArrowUp: { x: 0, y: -1 },
            ArrowDown: { x: 0, y: 1 },
            ArrowLeft: { x: -1, y: 0 },
            ArrowRight: { x: 1, y: 0 },
          };
          const dir = dirs[e.code];
          const p = cursor ?? world(view, center(size.current));
          if (dir) {
            e.preventDefault();
            e.stopPropagation();
            const amount = (snap || step(view.scale, 4)) * (e.shiftKey ? 10 : 1);
            setCursor(snapPoint({ x: p.x + dir.x * amount, y: p.y + dir.y * amount }, snap));
          } else if (e.code === 'Enter' && (e.shiftKey || !multi || !enough)) {
            e.stopPropagation();
            e.preventDefault();
            place(p);
            setCursor(null);
          }
        }}
      >
        <Scene doc={doc} target={state.target} view={view} look={look} />
        {(kind || multi) && (
          <g pointerEvents="none" stroke="var(--accent)" strokeWidth={2} fill="none">
            <polyline points={coords(drawing.map((p) => screen(view, p)))} />
            {drawing.map((p, i) => (
              <circle
                key={i}
                {...{ cx: screen(view, p).x, cy: screen(view, p).y }}
                r={i ? 3.5 : 6}
                fill="var(--surface)"
              />
            ))}
            {last && previous && measured && (!marker || !cursor || distance(last, cursor) < 1e-8) && (
              <text x={measured.x} y={measured.y - 12} textAnchor="middle" className="measure">
                {format(distance(last, previous))} м
              </text>
            )}
            {marker && <circle cx={marker.x} cy={marker.y} r={4} />}
            {last && mid && marker && cursor && distance(last, cursor) > 1e-8 && (
              <>
                <line
                  x1={screen(view, last).x}
                  y1={screen(view, last).y}
                  x2={marker.x}
                  y2={marker.y}
                  strokeDasharray="5 4"
                />
                <text x={mid.x} y={mid.y - 12} textAnchor="middle" className="measure">
                  {format(distance(last, cursor))} м
                </text>
              </>
            )}
          </g>
        )}
      </svg>
      {(multi || kind) && (
        <div className="drawing-bar floating">
          <span>
            {tool === 'boundary' ? 'Контур' : kind ? kinds[kind][1] : ''} ·{' '}
            {multi ? 'Додайте точки' : list === 'entrances' ? 'Виберіть сторону' : 'Вкажіть місце'}
          </span>
          {region && (
            <button
              onClick={() => {
                setPolygon(!polygon);
                send({ type: 'draw', drawing: [] });
              }}
              aria-pressed={polygon}
            >
              За точками
            </button>
          )}
          {multi && (
            <>
              <button
                aria-label="Прибрати останню точку"
                disabled={!drawing.length}
                onClick={() => send({ type: 'draw', drawing: drawing.slice(0, -1) })}
              >
                <Undo2 />
              </button>
              <button className="primary" disabled={!enough} onClick={finish}>
                <Check />
                Готово
              </button>
            </>
          )}
          <button aria-label="Скасувати малювання" onClick={cancel}>
            <X />
          </button>
        </div>
      )}
      <div className="map-bottom">
        <div className="scale" style={{ width: scale * view.scale }}>
          <span>{scaleText}</span>
        </div>
        <div className="zoom floating">
          <button
            aria-label="Прив’язка до сітки"
            aria-pressed={magnet}
            title="Прив’язка до сітки"
            onClick={() => setMagnet(!magnet)}
          >
            <Magnet />
            <span>{snap ? format(snap) + ' м' : 'Вимк.'}</span>
          </button>
          <i />
          <button aria-label="Зменшити" title="Зменшити" onClick={() => magnify(0.8)}>
            <Minus />
          </button>
          <button aria-label="Збільшити" title="Збільшити" onClick={() => magnify(1.25)}>
            <Plus />
          </button>
          <button aria-label="Вмістити у вікно" title="Вмістити у вікно" onClick={reset}>
            <Maximize />
          </button>
        </div>
      </div>
    </section>
  );
}
