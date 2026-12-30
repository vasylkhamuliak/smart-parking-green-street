'use client';
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { useTranslations } from 'next-intl';
import { boundsOf, type MapSpace, type Placement, type Point, type SpaceState, type Yard } from '@spgs/yard';
import type { ParkingMark } from '@spgs/shared';
import { coords } from '../editor/Symbols';

export type Ghost = Placement & { length: number; width: number; blocked: boolean };
export type Space = MapSpace & { state: SpaceState };

interface Props {
  yard: Yard;
  spaces: Space[];
  showSpaces: boolean;
  marks: (ParkingMark & { name: string })[];
  ghost: Ghost | null;
  /** While placing, a tap on the ground moves the new car there. */
  placing: boolean;
  pick: (target: { space: number } | { mark: string } | { point: Point }) => void;
  nudge: (dx: number, dy: number) => void;
}

/** Turns the drawing by the heading of a car or a space around its centre. */
const at = ({ center, headingDeg }: Placement) => `translate(${center.x} ${center.y}) rotate(${headingDeg})`;

const pressed = (action: () => void) => (event: KeyboardEvent) => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  action();
};

/** An upright sign: a bolt for charging, a wheel and a rider for accessible places. */
function Kind({ kind, turn }: { kind: 'accessible' | 'electric'; turn: number }) {
  return (
    <g className="bay-kind" transform={`rotate(${turn})`}>
      {kind === 'electric' ? (
        <path d="M0.2 -0.9 L-0.55 0.15 H-0.05 L-0.2 0.9 L0.55 -0.15 H0.05 Z" />
      ) : (
        <>
          <circle cx={-0.05} cy={-0.7} r={0.22} />
          <path className="line" d="M-0.05 -0.35 V0.2 H0.4 L0.65 0.75 M-0.3 0 A0.55 0.55 0 1 0 0.35 0.65" />
        </>
      )}
    </g>
  );
}

function Body({ length, width }: { length: number; width: number }) {
  return (
    <>
      <rect className="body" x={-width / 2} y={-length / 2} width={width} height={length} rx={0.55} />
      <rect className="glass" x={-width / 2 + 0.25} y={-length / 2 + 1} width={width - 0.5} height={0.9} rx={0.3} />
    </>
  );
}

export function ParkingPlan({ yard, spaces, showSpaces, marks, ghost, placing, pick, nudge }: Props) {
  const t = useTranslations('parking');
  const svg = useRef<SVGSVGElement>(null);
  const plan = useRef<SVGGElement>(null);
  const [portrait, setPortrait] = useState(false);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect;
      setPortrait(height > width);
    });
    observer.observe(svg.current!);
    return () => observer.disconnect();
  }, []);
  const { minX, minY, width, depth } = boundsOf(yard.boundary.vertices);
  // A wide yard stands upright on a phone, so it gets as large as the screen allows.
  const turned = portrait !== depth > width;
  const margin = 1;
  const viewBox = (
    turned
      ? [-(minY + depth) - margin, minX - margin, depth + margin * 2, width + margin * 2]
      : [minX - margin, minY - margin, width + margin * 2, depth + margin * 2]
  ).join(' ');

  function tap(event: MouseEvent) {
    const matrix = plan.current!.getScreenCTM();
    if (!placing || !matrix) return;
    const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    pick({ point: { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 } });
  }
  /** Arrow keys move the new car as they look on the screen. */
  function steer(event: KeyboardEvent) {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!step) return;
    event.preventDefault();
    const [dx, dy] = step as [number, number];
    if (turned) nudge(dy / 4, -dx / 4);
    else nudge(dx / 4, dy / 4);
  }

  return (
    <svg ref={svg} className="parking-plan" viewBox={viewBox} role="group" aria-label={t('map')} onClick={tap}>
      <g ref={plan} transform={turned ? 'rotate(90)' : undefined}>
        <polygon className="yard-ground" points={coords(yard.boundary.vertices)} />
        {yard.entrances.map((e) => (
          <line key={e.id} className="yard-entrance" x1={e.start.x} y1={e.start.y} x2={e.end.x} y2={e.end.y} />
        ))}
        {yard.parkingZones
          .filter((z) => z.kind === 'forbidden')
          .map((z) => (
            <polygon key={z.id} className="yard-forbidden" points={coords(z.polygon)} />
          ))}
        {yard.obstacles.map((o) => (
          <polygon key={o.id} className={'yard-obstacle ' + o.kind} points={coords(o.polygon)} />
        ))}
        {yard.barriers.map((b) => (
          <polyline key={b.id} className={'yard-barrier ' + b.kind} points={coords(b.path)} />
        ))}
        {spaces.map((space, i) => {
          // An empty space is always shown as a target; its markings can be hidden.
          if (!showSpaces && space.state !== 'free') return null;
          const open = space.state === 'free';
          const choose = () => pick({ space: i });
          return (
            <g
              key={space.id ?? i}
              className={'bay ' + space.state + (showSpaces ? '' : ' unmarked')}
              transform={at(space)}
              {...(open && {
                role: 'button',
                tabIndex: 0,
                'aria-label': [
                  t('space', { number: space.label ?? i + 1, state: t(space.state) }),
                  ...(space.kind === 'standard' ? [] : [t(space.kind)]),
                ].join(', '),
                onClick: (event: MouseEvent) => {
                  event.stopPropagation();
                  choose();
                },
                onKeyDown: pressed(choose),
              })}
            >
              <rect
                x={-space.width / 2 + 0.1}
                y={-space.length / 2}
                width={space.width - 0.2}
                height={space.length}
                rx={0.3}
              />
              {space.kind !== 'standard' && <Kind kind={space.kind} turn={-space.headingDeg - (turned ? 90 : 0)} />}
              {open && space.kind === 'standard' && <circle r={0.45} />}
            </g>
          );
        })}
        {marks.map((mark) => {
          const choose = () => pick({ mark: mark.id });
          return (
            <g
              key={mark.id}
              className={'parked' + (mark.own ? ' own' : '') + (mark.fresh ? '' : ' stale')}
              transform={at(mark)}
              role="button"
              tabIndex={0}
              aria-label={mark.name}
              onClick={(event) => {
                event.stopPropagation();
                choose();
              }}
              onKeyDown={pressed(choose)}
            >
              <Body length={mark.length} width={mark.width} />
              {!mark.fresh && (
                <text transform={`rotate(${-mark.headingDeg - (turned ? 90 : 0)})`} dy="0.7">
                  ?
                </text>
              )}
            </g>
          );
        })}
        {ghost && (
          <g
            className={'ghost' + (ghost.blocked ? ' blocked' : '')}
            transform={at(ghost)}
            role="button"
            tabIndex={0}
            aria-label={t('ghost')}
            onKeyDown={steer}
          >
            <Body length={ghost.length} width={ghost.width} />
          </g>
        )}
      </g>
    </svg>
  );
}
