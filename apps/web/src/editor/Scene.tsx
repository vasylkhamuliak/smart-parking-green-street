import { memo } from 'react';
import { boundsOf, sideLengths, type Point, type YardDocument } from '@spgs/yard';
import { Car, Opening, Ground, coords, hit } from './Symbols';
import { Dimensions } from './Dimensions';
import { boundary, points, same, type Target } from './objects';
import { distance, screen, step, type Look, type View } from './view';

const Edge = memo(
  function Edge({ a, b, i, active }: { a: Point; b: Point; i: number; active: boolean }) {
    return (
      <g
        className={'edge ' + (active ? 'active' : '')}
        data-testid={'edge-' + i}
        {...hit({ ...boundary, edge: i })}
      >
        <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="outline" />
        <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="hit-line" />
      </g>
    );
  },
  (prev, next) =>
    prev.active === next.active &&
    prev.a.x === next.a.x &&
    prev.a.y === next.a.y &&
    prev.b.x === next.b.x &&
    prev.b.y === next.b.y,
);
function Caption({ path, text }: { path: Point[]; text: string }) {
  const b = boundsOf(path);
  if (b.width < text.length * 8 + 14 || b.depth < 28) return null;
  return (
    <text x={b.minX + b.width / 2} y={b.minY + b.depth / 2 + 4} className="object-label" textAnchor="middle">
      {text}
    </text>
  );
}
function Handles({ path, target }: { path: Point[]; target: Target }) {
  const visible: Point[] = [];
  return path.map((p, i) => {
    const active = target.vertex === i;
    if (!active && visible.some((q) => distance(p, q) < 24)) return null;
    visible.push(p);
    return (
      <g
        key={i}
        className={'vertex ' + (active ? 'active' : '')}
        transform={'translate(' + p.x + ' ' + p.y + ')'}
        {...hit({ ...target, vertex: i })}
        data-testid={'vertex-' + i}
      >
        <circle className="handle" r={active ? 5.5 : 4} />
        <circle className="hit-point" r="10" fill="transparent" />
      </g>
    );
  });
}
export const Scene = memo(function Scene({
  doc,
  target,
  view,
  look,
}: {
  doc: YardDocument;
  target: Target;
  view: View;
  look: Look;
}) {
  const { yard, snapshot } = doc;
  const pixel = (p: Point) => screen(view, p);
  const outline = yard.boundary.vertices.map(pixel);
  const onBoundary = target.list === 'boundary';
  const edge = onBoundary ? target.edge : undefined;
  const positions = new Map(snapshot?.positions.map((p) => [p.vehicleId, p]));
  const activeCar = target.list === 'vehicles' ? target.id : null;
  const cars = activeCar
    ? snapshot?.vehicles.toSorted((a, b) => Number(a.id === activeCar) - Number(b.id === activeCar))
    : snapshot?.vehicles;
  return (
    <>
      <Ground look={look} outline={outline} unit={step(view.scale)} view={view} />
      {outline.map((a, i) => {
        const b = outline[(i + 1) % outline.length]!;
        return <Edge key={i} i={i} a={a} b={b} active={edge === i} />;
      })}
      <Dimensions look={look} outline={outline} lengths={sideLengths(yard.boundary.vertices)} edge={edge} />
      {(['parkingZones', 'obstacles', 'barriers'] as const).map((list) =>
        yard[list].map((o) => {
          const item = { list, id: o.id },
            active = same(item, target);
          const path = ('path' in o ? o.path : o.polygon).map(pixel),
            line = coords(path);
          const thickness = 'thickness' in o && o.thickness ? o.thickness * view.scale : 3;
          const stroke = active ? 'var(--accent)' : 'var(--line)';
          return (
            <g key={o.id} className={'object ' + o.kind} data-testid={'object-' + o.id} {...hit(item)}>
              {'path' in o ? (
                <>
                  <polyline
                    points={line}
                    stroke={stroke}
                    strokeWidth={Math.max(2, thickness)}
                    fill="none"
                    strokeLinejoin="round"
                  />
                  <polyline
                    points={line}
                    stroke={stroke}
                    strokeWidth={Math.max(7, thickness)}
                    strokeDasharray={o.kind === 'fence' ? '2 8' : '8 5'}
                    fill="none"
                  />
                  <polyline points={line} className="hit-line" />
                </>
              ) : (
                <>
                  <polygon
                    points={line}
                    stroke={stroke}
                    fill={
                      o.kind === 'forbidden'
                        ? 'url(#hatch)'
                        : list === 'parkingZones'
                          ? 'var(--zone)'
                          : 'var(--mass)'
                    }
                    strokeWidth={active ? 2.5 : 1.5}
                    strokeDasharray={list === 'parkingZones' ? '7 4' : undefined}
                  />
                  {o.kind === 'building' && <polygon points={line} fill="url(#hatch)" />}
                  {o.label && <Caption path={path} text={o.label} />}
                  {o.kind === 'tree' && !o.label && <Caption path={path} text="Дерево" />}
                </>
              )}
            </g>
          );
        }),
      )}
      {yard.entrances.map((o) => (
        <Opening
          key={o.id}
          yard={yard}
          o={o}
          view={view}
          active={target.list === 'entrances' && target.id === o.id}
        />
      ))}
      {cars?.map((car) => {
        const position = positions.get(car.id);
        return (
          position && <Car key={car.id} car={car} position={position} view={view} active={activeCar === car.id} />
        );
      })}
      {target.list !== 'vehicles' && target.list !== 'entrances' && (
        <Handles
          target={{
            list: target.list,
            id: target.id,
            ...(target.vertex !== undefined ? { vertex: target.vertex } : {}),
          }}
          path={onBoundary ? outline : points(doc, target).map(pixel)}
        />
      )}
    </>
  );
});
