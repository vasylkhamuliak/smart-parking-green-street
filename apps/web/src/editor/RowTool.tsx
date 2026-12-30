import { useMemo, useState, type PointerEvent } from 'react';
import { useTranslations } from 'next-intl';
import { Check, FlipVertical2, X } from 'lucide-react';
import {
  ROW_ANGLES,
  SPACE,
  SPACE_KINDS,
  rowSpaces,
  suggestSpaces,
  vehicleFootprint,
  type Point,
  type RowOptions,
  type RowSpace,
  type SpaceKind,
  type Yard,
} from '@spgs/yard';
import { Numeric } from './Fields';
import { coords } from './Symbols';
import { screen, world, type View } from './view';

/** Sizes of a space that the tool accepts, for small cars up to vans and trucks. */
export const WIDTH_M = { min: 2, max: 6 };
export const LENGTH_M = { min: 4, max: 20 };
export const within = (value: number, { min, max }: { min: number; max: number }) =>
  Math.min(max, Math.max(min, value));

/** The settings stay while rows are drawn one after another. */
export function useRowTool(yard: Yard, drawing: Point[], cursor: Point | null, active: boolean) {
  const [options, set] = useState<RowOptions>({ angle: 90, kind: 'standard', flip: false, ...SPACE });
  const [filling, fill] = useState(false);
  const [start, fixed] = drawing;
  const end = fixed ?? (start ? cursor : null);
  // A new row, or another tool, puts the suggestion away.
  if (filling && (!active || start)) fill(false);
  const suggested = useMemo(() => (active ? suggestSpaces(yard, options) : []), [active, yard, options]);
  const row = useMemo(() => (start && end ? rowSpaces(yard, start, end, options) : []), [yard, start, end, options]);
  const zones = filling && !start;
  return {
    options,
    spaces: zones ? suggested : row,
    finished: zones || !!fixed,
    zones,
    suggested: suggested.length,
    fill,
    change: (patch: Partial<RowOptions>) => set((current) => ({ ...current, ...patch })),
  };
}
type Tool = ReturnType<typeof useRowTool>;

/** The line of the row, its ends that can be dragged, and the spaces it gives. */
export function RowPreview({
  spaces,
  drawing,
  cursor,
  view,
  move,
}: {
  spaces: RowSpace[];
  drawing: Point[];
  cursor: Point | null;
  view: View;
  move: (index: number, to: Point) => void;
}) {
  const [start, end = cursor] = drawing;
  const drag = (index: number) => ({
    onPointerDown(event: PointerEvent<SVGCircleElement>) {
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove(event: PointerEvent<SVGCircleElement>) {
      event.stopPropagation();
      if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
      const box = event.currentTarget.ownerSVGElement!.getBoundingClientRect();
      move(index, world(view, { x: event.clientX - box.left, y: event.clientY - box.top }));
    },
    onPointerUp: (event: PointerEvent<SVGCircleElement>) => event.stopPropagation(),
  });
  return (
    <g className="row-preview">
      {spaces.map((space, i) => (
        <polygon
          key={i}
          data-testid="row-space"
          points={coords(vehicleFootprint(space, space).map((p) => screen(view, p)))}
        />
      ))}
      {start && end && (
        <line
          x1={screen(view, start).x}
          y1={screen(view, start).y}
          x2={screen(view, end).x}
          y2={screen(view, end).y}
          pointerEvents="none"
        />
      )}
      {drawing.map((p, i) => (
        <circle key={i} data-testid={'row-end-' + i} cx={screen(view, p).x} cy={screen(view, p).y} r={7} {...drag(i)} />
      ))}
    </g>
  );
}

export function RowPanel({
  tool: { options, spaces, finished, zones, suggested, fill, change },
  started,
  add,
  cancel,
}: {
  tool: Tool;
  started: boolean;
  add: () => void;
  cancel: () => void;
}) {
  const t = useTranslations('spaces');
  const canvas = useTranslations('canvas');
  return (
    <div className="row-panel floating">
      <p>
        <span role="status">
          {zones ? t('inZones') : !started ? t('start') : !finished ? t('end') : spaces.length ? '' : t('none')}
        </span>
        {!started && suggested > 0 && (
          <button aria-pressed={zones} onClick={() => fill(!zones)}>
            {t('fill')}
          </button>
        )}
      </p>
      <label className="field">
        {t('angle')}
        <select
          disabled={zones}
          value={options.angle}
          onChange={(e) => change({ angle: Number(e.target.value) as RowOptions['angle'] })}
        >
          {ROW_ANGLES.map((angle) => (
            <option key={angle} value={angle}>
              {angle ? angle + '°' : t('parallel')}
            </option>
          ))}
        </select>
      </label>
      <Numeric
        label={t('width')}
        positive
        value={options.width}
        change={(n) => change({ width: within(n, WIDTH_M) })}
      />
      <Numeric
        label={t('length')}
        positive
        value={options.length}
        change={(n) => change({ length: within(n, LENGTH_M) })}
      />
      <label className="field wide">
        {t('kind')}
        <select value={options.kind} onChange={(e) => change({ kind: e.target.value as SpaceKind })}>
          {SPACE_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {t(kind)}
            </option>
          ))}
        </select>
      </label>
      <button
        aria-label={t('flip')}
        title={t('flip')}
        aria-pressed={options.flip}
        disabled={zones}
        onClick={() => change({ flip: !options.flip })}
      >
        <FlipVertical2 />
      </button>
      <button className="primary" disabled={!finished || !spaces.length} onClick={add}>
        <Check />
        {t('add', { count: spaces.length })}
      </button>
      <button aria-label={canvas('cancel')} onClick={cancel}>
        <X />
      </button>
    </div>
  );
}
