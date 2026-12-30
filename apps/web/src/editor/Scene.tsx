import { memo } from 'react';
import { useTranslations } from 'next-intl';
import { boundsOf, sideLengths, vehicleFootprint, type Point, type YardDocument } from '@spgs/yard';
import { Car, Opening, Ground, coords, hit } from './Symbols';
import { Dimensions } from './Dimensions';
import { boundary, points, same, type Target } from './objects';
import { SpaceSign } from './SpaceSign';
import { placeLabel, type Box } from './labels';
import { distance, screen, step, type View } from './view';

const Edge = memo(
  function Edge({ a, b, i, active }: { a: Point; b: Point; i: number; active: boolean }) {
    return (
      <g className={'edge ' + (active ? 'active' : '')} data-testid={'edge-' + i} {...hit({ ...boundary, edge: i })}>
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
function Caption({ path, text, cars }: { path: Point[]; text: string; cars: Box[] }) {
  const place = placeLabel(path, text, cars);
  if (!place) return null;
  const { x, y, width, covered } = place;
  return (
    <g className="object-label" transform={'translate(' + x + ' ' + y + ')'} data-covered={covered}>
      {covered && <rect x={-width / 2} y={-10} width={width} height={20} rx={3} />}
      <text y={4} textAnchor="middle">
        {text}
      </text>
    </g>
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
export const Scene = memo(function Scene({ doc, target, view }: { doc: YardDocument; target: Target; view: View }) {
  const t = useTranslations('kinds');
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
  const boxes = (snapshot?.vehicles ?? []).flatMap((car) => {
    const position = positions.get(car.id);
    if (!position) return [];
    const { minX, minY, width, depth } = boundsOf(vehicleFootprint(car, position).map(pixel));
    return { minX, minY, maxX: minX + width, maxY: minY + depth };
  });
  return (
    <>
      <Ground outline={outline} unit={step(view.scale)} view={view} />
      {outline.map((a, i) => {
        const b = outline[(i + 1) % outline.length]!;
        return <Edge key={i} i={i} a={a} b={b} active={edge === i} />;
      })}
      <Dimensions outline={outline} lengths={sideLengths(yard.boundary.vertices)} edge={edge} />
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
                      o.kind === 'forbidden' ? 'url(#hatch)' : list === 'parkingZones' ? 'var(--zone)' : 'var(--mass)'
                    }
                    strokeWidth={active ? 2.5 : 1.5}
                    strokeDasharray={list === 'parkingZones' ? '7 4' : undefined}
                  />
                  {o.kind === 'building' && <polygon points={line} fill="url(#hatch)" />}
                </>
              )}
            </g>
          );
        }),
      )}
      {yard.parkingSpaces?.map((space) => {
        const item = { list: 'parkingSpaces' as const, id: space.id },
          active = same(item, target);
        const c = pixel(space.center);
        return (
          <g key={space.id} className="plan-space" data-testid={'object-' + space.id} {...hit(item)}>
            <polygon
              points={coords(vehicleFootprint(space, space).map(pixel))}
              stroke={active ? 'var(--accent)' : 'var(--line)'}
              strokeWidth={active ? 2.5 : 1}
              fill={active ? 'var(--tint)' : 'transparent'}
            />
            {space.kind !== 'standard' && (
              <g transform={`translate(${c.x} ${c.y}) scale(${view.scale})`}>
                <SpaceSign kind={space.kind} turn={0} />
              </g>
            )}
          </g>
        );
      })}
      {yard.entrances.map((o) => (
        <Opening key={o.id} yard={yard} o={o} view={view} active={target.list === 'entrances' && target.id === o.id} />
      ))}
      {cars?.map((car) => {
        const position = positions.get(car.id);
        return position && <Car key={car.id} car={car} position={position} view={view} active={activeCar === car.id} />;
      })}
      {[...yard.parkingZones, ...yard.obstacles].map((o) => {
        const text = o.label || (o.kind === 'tree' ? t('tree') : '');
        return text && <Caption key={o.id} path={o.polygon.map(pixel)} text={text} cars={boxes} />;
      })}
      {target.list !== 'vehicles' && target.list !== 'entrances' && target.list !== 'parkingSpaces' && (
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
