import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react';
import { snapPoint, type Point } from '@spgs/yard';
import { useTranslations } from 'next-intl';
import { Check, Magnet, Maximize, Minus, Plus, Undo2, X } from 'lucide-react';
import { addSpaces, create, footprint, kinds, points, type Target } from './objects';
import { center, distance, fit, middle, screen, step, world, zoom, type Size, type View } from './view';
import { useNumbers } from '../i18n/numbers';
import { useGestures } from './gestures';
import { coords } from './Symbols';
import { Scene } from './Scene';
import { RowPanel, RowPreview, useRowTool } from './RowTool';
import type { State, Send } from './state';
import { PhotoLayer } from '../look/PhotoLayer';
import type { Look } from '../look/use-look';

export interface Controls {
  jump: (t: Target) => void;
  finish: () => void;
  cancelDrag: () => boolean;
  snap: number;
}
interface Props {
  state: State;
  send: Send;
  ref: Ref<Controls>;
  cancel: () => void;
  look: Look;
}
export function Canvas({ state, send, ref, cancel, look }: Props) {
  const t = useTranslations();
  const numbers = useNumbers();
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
  const currentOutline = useRef(outline);
  useLayoutEffect(() => {
    currentOutline.current = outline;
  }, [outline]);
  const snap = magnet ? step(view.scale, 4) : 0;
  const scale = step(view.scale, 40);
  const row = tool === 'spaces';
  const kind = tool === 'select' || tool === 'pan' || tool === 'boundary' || row ? null : tool;
  const list = kind ? kinds[kind] : null;
  const region = list === 'obstacles' || list === 'parkingZones';
  const multi = tool === 'boundary' || list === 'barriers' || (region && polygon);
  const enough = drawing.length >= (list === 'barriers' ? 2 : 3);
  const reset = () => update(fit(outline.length ? outline : drawing, size.current));
  const magnify = (factor: number) => update(zoom(live.current, center(size.current), factor));
  function finish() {
    if (row) {
      addRow();
      return;
    }
    if (!enough || tool === 'select' || tool === 'pan') return;
    send({ type: 'edit', ...create(doc, tool, drawing) });
  }
  function place(p: Point) {
    if (tool === 'select' || tool === 'pan') return;
    // The first point starts a row, any later one moves its end.
    if (tool === 'spaces') {
      send({ type: 'draw', drawing: [drawing[0] ?? p, ...(drawing[0] ? [p] : [])] });
      return;
    }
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
  const rowTool = useRowTool(doc.yard, row ? drawing : [], cursor, row);
  function addRow() {
    if (!rowTool.spaces.length) return;
    send({ type: 'edit', doc: addSpaces(doc, rowTool.spaces) });
    rowTool.fill(false);
    // The tool stays, so that rows can be drawn one after another.
    send({ type: 'tool', tool: 'spaces' });
  }
  useImperativeHandle(ref, () => ({
    snap,
    finish,
    cancelDrag,
    jump(target) {
      const path = points(doc, target);
      const p = path[target.vertex ?? target.edge ?? -1];
      if (path.length) {
        const available = { ...size.current };
        if (window.matchMedia('(max-width:760px)').matches) available.height *= 0.62;
        const next = fit(path, available);
        const c = center(available);
        const at = p ?? world(next, c);
        const scale = p ? Math.max(next.scale, view.scale) : next.scale;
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
      if (!prev.width || row) update(fit(currentOutline.current, size.current));
      else update(zoom(live.current, center(prev), 1, center(size.current)));
    }
    const observer = new ResizeObserver(resize);
    observer.observe(node);
    if (!size.current.width && !currentOutline.current.length) node.focus();
    resize();
    function wheel(e: WheelEvent) {
      e.preventDefault();
      const r = node.getBoundingClientRect();
      const dy = e.deltaY * (e.deltaMode ? 16 : 1);
      update(
        zoom(live.current, { x: e.clientX - r.x, y: e.clientY - r.y }, Math.exp(-dy * (e.ctrlKey ? 0.008 : 0.0018))),
      );
    }
    node.addEventListener('wheel', wheel, { passive: false });
    return () => {
      observer.disconnect();
      node.removeEventListener('wheel', wheel);
    };
  }, [row]);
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
    <section className="map" aria-label={t('canvas.area')}>
      <svg
        {...handlers}
        ref={svg}
        className={'canvas ' + (kind || multi || row ? 'drawing' : tool)}
        aria-label={t('canvas.map')}
        role="application"
        tabIndex={0}
        onKeyDown={(e) => {
          if (!kind && !multi && !row) return;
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
        <Scene doc={doc} target={state.target} view={view} />
        {look.photo && <PhotoLayer photo={look.photo} view={view} measure={look.measure} mark={look.setMeasure} />}
        {row && (
          <RowPreview
            spaces={rowTool.spaces}
            drawing={drawing}
            cursor={cursor}
            view={view}
            move={(i, p) => send({ type: 'draw', drawing: drawing.with(i, snapPoint(p, snap)) })}
          />
        )}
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
                {numbers.metres(distance(last, previous))}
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
                  {numbers.metres(distance(last, cursor))}
                </text>
              </>
            )}
          </g>
        )}
      </svg>
      {row && <RowPanel tool={rowTool} started={drawing.length > 0} add={addRow} cancel={cancel} />}
      {(multi || kind) && (
        <div className="drawing-bar floating">
          <span>
            {t('canvas.hint', {
              shape: kind ? t(`kinds.${kind}`) : t('canvas.outline'),
              action: t(multi ? 'canvas.addPoints' : list === 'entrances' ? 'canvas.chooseSide' : 'canvas.choosePlace'),
            })}
          </span>
          {region && (
            <button
              onClick={() => {
                setPolygon(!polygon);
                send({ type: 'draw', drawing: [] });
              }}
              aria-pressed={polygon}
            >
              {t('newYard.points')}
            </button>
          )}
          {multi && (
            <>
              <button
                aria-label={t('canvas.removePoint')}
                disabled={!drawing.length}
                onClick={() => send({ type: 'draw', drawing: drawing.slice(0, -1) })}
              >
                <Undo2 />
              </button>
              <button className="primary" disabled={!enough} onClick={finish}>
                <Check />
                {t('canvas.done')}
              </button>
            </>
          )}
          <button aria-label={t('canvas.cancel')} onClick={cancel}>
            <X />
          </button>
        </div>
      )}
      <div className="map-bottom">
        {/* Set from the script: the page policy blocks a style attribute in server-rendered HTML. */}
        <div className="scale" ref={(node) => void node?.style.setProperty('width', scale * view.scale + 'px')}>
          <span>{numbers.scale(scale)}</span>
        </div>
        <div className="zoom floating">
          <button
            aria-label={t('canvas.snap')}
            aria-pressed={magnet}
            title={t('canvas.snap')}
            onClick={() => setMagnet(!magnet)}
          >
            <Magnet />
            <span>{snap ? numbers.metres(snap) : t('canvas.snapOff')}</span>
          </button>
          <i />
          <button aria-label={t('canvas.zoomOut')} title={t('canvas.zoomOut')} onClick={() => magnify(0.8)}>
            <Minus />
          </button>
          <button aria-label={t('canvas.zoomIn')} title={t('canvas.zoomIn')} onClick={() => magnify(1.25)}>
            <Plus />
          </button>
          <button aria-label={t('canvas.fit')} title={t('canvas.fit')} onClick={reset}>
            <Maximize />
          </button>
        </div>
      </div>
    </section>
  );
}
