import { memo } from 'react';
import type { Vehicle, VehiclePosition, Point, Entrance, Yard } from '@spgs/yard';
import { pointInPolygon } from '@spgs/yard';
import { distance, middle, screen, type View, type Look } from './view';
import type { Target } from './objects';

export const hit = (t: Target) => ({ 'data-target': JSON.stringify(t) });
export const coords = (points: Point[]) => points.map((p) => p.x + ',' + p.y).join(' ');

export function Ground({ look, view, unit, outline }: { look: Look; view: View; unit: number; outline: Point[] }) {
  const pitch = unit * view.scale;
  return (
    <>
      <defs>
        <g id="vehicle-symbol">
          <Shape look={look} />
        </g>
        <pattern id="grid" patternUnits="userSpaceOnUse" width={pitch} height={pitch} x={view.x} y={view.y}>
          {look === 'ink' ? (
            <path d={'M0 ' + pitch + 'V0H' + pitch} stroke="var(--grid)" fill="none" />
          ) : (
            <circle cx={1} cy={1} r={look === 'street' ? 0.72 : 0.88} fill="var(--grid)" />
          )}
        </pattern>
        <pattern id="hatch" patternUnits="userSpaceOnUse" width="8" height="8">
          <path d="M-1 1L1 -1M0 8L8 0M7 9L9 7" stroke="var(--line)" opacity=".42" />
        </pattern>
      </defs>
      {outline.length > 0 && (
        <polygon
          points={coords(outline)}
          fill="var(--ground)"
          stroke={look === 'street' ? 'var(--curb)' : 'none'}
          strokeWidth={10}
          strokeLinejoin="round"
        />
      )}
      <rect width="100%" height="100%" fill="url(#grid)" opacity={look === 'street' ? 0.52 : 1} />
    </>
  );
}
const body = 'M3 10 Q4 2 12 1 Q20 -1 28 1 Q36 2 37 10 L39 25 L39 78 Q39 89 33 90 Q20 93 7 90 Q1 89 1 78 V25Z';
const glass =
  'M5 31 Q20 24 35 31 L32 44 Q20 41 8 44ZM8 66 Q20 69 32 66L35 76Q20 80 5 76ZM4 35L7 46V64L4 73ZM36 35L33 46V64L36 73Z';
const Shape = memo(function Shape({ look }: { look: Look }) {
  if (look === 'ink')
    return (
      <g stroke="var(--shell)" strokeWidth="1.4" fill="none">
        <path d="M1 12L7 1H33L39 12V85L35 91H5L1 85Z" fill="var(--paint)" />
        <path d="M2 12V28M38 12V28M2 65V81M38 65V81" strokeWidth="4" />
        <path d="M6 31L34 31L30 44H10ZM10 65H30L34 74H6Z" fill="var(--glass)" />
        <path d="M20 20V85" strokeDasharray="5 4" />
        <path d="M20 6L12 21L20 17L28 21Z" fill="var(--shell)" />
      </g>
    );
  return (
    <g strokeLinejoin="round">
      {look === 'street' && <path d="M2 17V31M38 17V31M2 65V79M38 65V79" strokeWidth="4" stroke="#343938" />}
      <path d={body} fill="var(--paint)" stroke="var(--shell)" strokeWidth="1.6" />
      <path d={glass} fill="var(--glass)" stroke="var(--shell)" strokeWidth=".9" />
      {look === 'plan' && (
        <path
          d="M7 10L9 25Q20 22 31 25L33 10M5 53H8M32 53H35M7 80Q20 83 33 80"
          stroke="var(--shell)"
          opacity=".6"
          fill="none"
        />
      )}
      {look === 'street' && (
        <path d="M6 12Q20 6 34 12L31 24Q20 21 9 24ZM10 46Q20 44 30 46V62Q20 64 10 62Z" fill="#fff" opacity=".58" />
      )}
      <path
        d="M5 12L7 7L13 5M27 5L33 7L35 12"
        stroke={look === 'plan' ? 'var(--shell)' : '#fff'}
        strokeWidth="3"
        fill="none"
      />
      <path d="M5 83L6 87L12 88M28 88L34 87L35 83" fill="none" stroke="var(--shell)" strokeWidth="2.5" />
      <path d="M14 18L20 12L26 18" fill="none" stroke="#283135" strokeWidth="2.8" />
    </g>
  );
});
export const Car = memo(function Car({
  car,
  position,
  view,
  active,
}: {
  car: Vehicle;
  position: VehiclePosition;
  view: View;
  active: boolean;
}) {
  const { x, y } = screen(view, position.center),
    w = car.width * view.scale,
    h = car.length * view.scale;
  const target: Target = { list: 'vehicles', id: car.id };
  return (
    <g
      transform={'translate(' + x + ' ' + y + ') rotate(' + position.headingDeg + ')'}
      className="object"
      data-testid={'vehicle-' + car.id}
      {...hit(target)}
    >
      <rect x={-w / 2} y={-h / 2} width={w} height={h} fill="transparent" />
      <g transform={'scale(' + w / 40 + ' ' + h / 92 + ') translate(-20 -46)'}>
        <use href="#vehicle-symbol" />
      </g>
      <rect
        className={'halo ' + (active ? 'active' : '')}
        x={-w / 2 - 3}
        y={-h / 2 - 3}
        width={w + 6}
        height={h + 6}
        rx={Math.min(w / 4, 8)}
      />
      {active && (
        <g data-rotate="" style={{ cursor: 'grab' }}>
          <path d={'M0 ' + (-h / 2 - 3) + 'v-24'} stroke="var(--accent)" strokeWidth="1.5" />
          <circle cy={-h / 2 - 28} r="6" className="handle" />
          <circle cy={-h / 2 - 28} r="22" fill="transparent" data-testid="rotate" />
        </g>
      )}
    </g>
  );
});

export function Opening({ o, yard, view, active }: { o: Entrance; yard: Yard; view: View; active: boolean }) {
  const a = screen(view, o.start),
    b = screen(view, o.end),
    m = middle(a, b),
    c = middle(o.start, o.end);
  const length = distance(a, b),
    angle = Math.atan2(b.y - a.y, b.x - a.x);
  const inward =
    pointInPolygon(
      { x: c.x - Math.sin(angle) * 0.001, y: c.y + Math.cos(angle) * 0.001 },
      yard.boundary.vertices,
    ) === 'inside';
  const direction = inward ? 1 : -1;
  return (
    <g
      {...hit({ list: 'entrances', id: o.id })}
      data-testid={'object-' + o.id}
      className="object"
      transform={'translate(' + m.x + ' ' + m.y + ') rotate(' + (angle * 180) / Math.PI + ')'}
    >
      <line x1={-length / 2} x2={length / 2} stroke="var(--ground)" strokeWidth="12" />
      <g stroke={active ? 'var(--accent)' : 'var(--line)'} strokeWidth="2" fill="none">
        <line x1={-length / 2} x2={length / 2} strokeDasharray="3 5" strokeWidth="1" />
        {[-length / 2, length / 2].map((x, i) => (
          <line key={i} x1={x} x2={x} y1="-6" y2="6" strokeWidth="3" />
        ))}
        {(o.kind === 'both' ? [direction, -direction] : [o.kind === 'entry' ? direction : -direction]).map(
          (sign, i) => (
            <path
              key={i}
              transform={'translate(' + (o.kind === 'both' ? (i ? 6 : -6) : 0) + ' 0) scale(1 ' + sign + ')'}
              d="M0 -9V9M-5 4L0 9L5 4"
            />
          ),
        )}
      </g>
      <rect
        className={'halo ' + (active ? 'active' : '')}
        x={-length / 2 - 4}
        y="-13"
        width={length + 8}
        height="26"
        rx="3"
      />
      <line className="hit-line" x1={-length / 2} x2={length / 2} />
    </g>
  );
}
