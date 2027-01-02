'use client';
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { useTranslations } from 'next-intl';
import {
  boundsOf,
  type MapSpace,
  type Placement,
  type Point,
  type SpaceState,
  type Yard,
  type YardScene,
} from '@spgs/yard';
import { SceneLayer, SceneTrees } from './SceneLayer';
import type { ParkingMark } from '@spgs/shared';
import { coords } from '../editor/Symbols';
import { SpaceSign } from '../editor/SpaceSign';

export type Ghost = Placement & { length: number; width: number; blocked: boolean };
export type Space = MapSpace & { state: SpaceState };

interface Props {
  yard: Yard;
  scene: YardScene | null;
  spaces: Space[];
  marks: (ParkingMark & { name: string })[];
  ghost: Ghost | null;
  /** While placing, a tap on the ground moves the new car there. */
  placing: boolean;
  /** A tap on free ground chooses that point. */
  ground: boolean;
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

export function Body({ length, width }: { length: number; width: number }) {
  return (
    <>
      <rect className="body" x={-width / 2} y={-length / 2} width={width} height={length} rx={0.55} />
      <rect className="glass" x={-width / 2 + 0.25} y={-length / 2 + 1} width={width - 0.5} height={0.9} rx={0.3} />
    </>
  );
}

export function ParkingPlan({ yard, scene, spaces, marks, ghost, placing, ground, pick, nudge }: Props) {
  const t = useTranslations('parking');
  const svg = useRef<SVGSVGElement>(null);
  const draft = useRef<SVGGElement>(null);
  // Only a car placed by hand takes the focus: a suggestion must not, as it appears by itself.
  const byHand = placing && !!ghost;
  useEffect(() => {
    if (byHand) draft.current?.focus();
  }, [byHand]);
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
    if (!ground || !matrix) return;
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
    <svg
      ref={svg}
      className={'parking-plan' + (scene ? ' scenic' : '')}
      viewBox={viewBox}
      role="group"
      aria-label={t('map')}
      onClick={tap}
    >
      <g ref={plan} transform={turned ? 'rotate(90)' : undefined}>
        <polygon
          className={'yard-ground' + (scene ? ' scene-fill ' + scene.ground : '')}
          points={coords(yard.boundary.vertices)}
        />
        {scene && <SceneLayer scene={scene} />}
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
          const open = space.state === 'free';
          const choose = () => pick({ space: i });
          const number = space.label || i + 1;
          /** Keeps a sign or a number readable, whichever way the space and the plan are turned. */
          const upright = -space.headingDeg - (turned ? 90 : 0);
          return (
            <g
              key={space.id ?? i}
              className={'bay ' + space.state}
              transform={at(space)}
              {...(open && {
                role: 'button',
                tabIndex: 0,
                'aria-label': [
                  t('space', { number, state: t(space.state) }),
                  ...(space.kind === 'standard' ? [] : [t(space.kind)]),
                ].join(', '),
                onClick: (event: MouseEvent) => {
                  if (placing) return;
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
                rx={scene ? 0.08 : 0.3}
              />
              {space.kind !== 'standard' && <SpaceSign kind={space.kind} turn={upright} />}
              {space.state !== 'taken' && (
                // A sign has the middle, so the number of such a space stands towards one end.
                <g
                  transform={`translate(0 ${space.kind === 'standard' ? 0 : space.length / 2 - 1}) rotate(${upright})`}
                >
                  <text dy="0.35em">{number}</text>
                </g>
              )}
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
        {scene && <SceneTrees scene={scene} />}
        {ghost && (
          <g
            ref={draft}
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
