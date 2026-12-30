import preview from '@spgs/yard/demo.json';
import { parseYardDocument, vehicleFootprint, type ParkingSnapshot, type Point, type Yard } from '@spgs/yard';

const parsed = parseYardDocument(preview);
if (!parsed.ok) throw new Error('Invalid demo yard');
const demo = parsed.document;

/** Heights in metres, only for the look of the model. */
const heights = { building: 11, tree: 3.5, pole: 4, other: 0.6, car: 1.5 };
type Material = keyof typeof heights | 'visitor';

const project = ({ x, y }: Point, height = 0) => ({ x: (x - y) * 0.866, y: (x + y) * 0.5 - height });
const points = (list: Point[]) => list.map(({ x, y }) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
const flat = (list: Point[], height = 0) => points(list.map((point) => project(point, height)));
/** Grows towards the viewer. */
const depth = (list: Point[]) => list.reduce((sum, { x, y }) => sum + x + y, 0) / list.length;

const along = (from: Point, to: Point, t: number): Point => ({
  x: from.x + (to.x - from.x) * t,
  y: from.y + (to.y - from.y) * t,
});

/** Rows of windows on one wall. A wall at the back is covered by those drawn after it. */
function Windows({ from, to, height }: { from: Point; to: Point; height: number }) {
  const columns = Math.floor(Math.hypot(to.x - from.x, to.y - from.y) / 2.4);
  const floors = Math.floor(height / 2.7);
  return Array.from({ length: columns * floors }, (_, i) => {
    const column = i % columns;
    const floor = Math.floor(i / columns);
    const [left, right] = [0.22, 0.78].map((part) => project(along(from, to, (column + part) / columns)));
    const bottom = (floor * height) / floors + 0.8;
    return (
      <polygon
        key={i}
        // Some windows are lit, always the same ones.
        className={(column * 3 + floor * 7) % 5 < 2 ? 'model-window lit' : 'model-window'}
        points={points([
          { x: left!.x, y: left!.y - bottom },
          { x: right!.x, y: right!.y - bottom },
          { x: right!.x, y: right!.y - bottom - 1.3 },
          { x: left!.x, y: left!.y - bottom - 1.3 },
        ])}
      />
    );
  });
}

function Block({ outline, height, base = 0 }: { outline: Point[]; height: number; base?: number }) {
  const walls = outline
    .map((from, i) => [from, outline[(i + 1) % outline.length]!] as const)
    .sort((a, b) => depth([...a]) - depth([...b]));
  return (
    <>
      {walls.map(([from, to], i) => (
        <g key={i}>
          <polygon
            className={Math.abs(from.x - to.x) > Math.abs(from.y - to.y) ? 'model-lit' : 'model-shade'}
            points={points([project(from, base), project(to, base), project(to, height), project(from, height)])}
          />
          {height > 5 && <Windows from={from} to={to} height={height} />}
        </g>
      ))}
      <polygon className="model-top" points={flat(outline, height)} />
    </>
  );
}

const center = (outline: Point[]): Point => ({
  x: outline.reduce((sum, { x }) => sum + x, 0) / outline.length,
  y: outline.reduce((sum, { y }) => sum + y, 0) / outline.length,
});

function Tree({ outline }: { outline: Point[] }) {
  const at = center(outline);
  const radius = Math.max(...outline.map((point) => Math.hypot(point.x - at.x, point.y - at.y)));
  const ground = project(at);
  return (
    <g className="model-tree">
      <ellipse className="model-shadow" cx={ground.x} cy={ground.y} rx={radius * 1.4} ry={radius * 0.7} />
      <rect className="model-trunk" x={ground.x - 0.2} y={ground.y - 2.2} width="0.4" height="2.2" />
      <ellipse className="model-shade" cx={ground.x} cy={ground.y - 3.6} rx={radius * 1.1} ry={radius * 1.6} />
      <ellipse className="model-top" cx={ground.x - 0.3} cy={ground.y - 3.9} rx={radius * 0.8} ry={radius * 1.25} />
    </g>
  );
}

function Solid({ outline, height, material }: { outline: Point[]; height: number; material: Material }) {
  if (material === 'tree') return <Tree outline={outline} />;
  const isCar = material === 'car' || material === 'visitor';
  const middle = center(outline);
  const lamp = project(middle, height);
  return (
    <g className={'model-' + material}>
      {isCar && <polygon className="model-shadow" points={flat(outline.map((point) => along(point, middle, -0.12)))} />}
      <Block outline={outline} height={isCar ? height * 0.6 : height} />
      {isCar && (
        <Block outline={outline.map((point) => along(point, middle, 0.38))} base={height * 0.6} height={height} />
      )}
      {material === 'pole' && <circle className="model-lamp" cx={lamp.x} cy={lamp.y} r="0.7" />}
    </g>
  );
}

/** The fictional yard as a small architectural model. */
function YardModel({ yard, snapshot, label }: { yard: Yard; snapshot?: ParkingSnapshot; label: string }) {
  const cars = new Map(snapshot?.vehicles.map((vehicle) => [vehicle.id, vehicle]));
  const parked = (snapshot?.positions ?? []).flatMap((position, i) => {
    const car = cars.get(position.vehicleId);
    const material: Material = i % 4 === 1 ? 'visitor' : 'car';
    return car ? [{ id: car.id, outline: vehicleFootprint(car, position), height: heights.car, material }] : [];
  });
  const solids = [
    ...yard.obstacles.map(({ id, kind, polygon }) => ({
      id,
      outline: polygon,
      height: heights[kind],
      material: kind,
    })),
    ...parked,
  ].sort((a, b) => depth(a.outline) - depth(b.outline));

  const ground = yard.boundary.vertices.map((point) => project(point));
  const xs = ground.map(({ x }) => x);
  const ys = ground.map(({ y }) => y);
  // Room above for the tallest solid and below for the edge of the base.
  const left = Math.min(...xs) - 1;
  const top = Math.min(...ys) - heights.building - 1;
  const view = [left, top, Math.max(...xs) + 1 - left, Math.max(...ys) + 3.5 - top].join(' ');

  return (
    <svg className="home-plan" viewBox={view} role="img" aria-label={label}>
      <polygon className="model-base" points={points(ground.map(({ x, y }) => ({ x, y: y + 2.2 })))} />
      <polygon className="model-ground" points={points(ground)} />
      {yard.parkingZones.map((zone) => (
        <polygon key={zone.id} className={'model-zone ' + zone.kind} points={flat(zone.polygon)} />
      ))}
      {solids.map(({ id, ...solid }) => (
        <Solid key={id} {...solid} />
      ))}
    </svg>
  );
}

export function DemoModel({ label }: { label: string }) {
  return <YardModel yard={demo.yard} {...(demo.snapshot && { snapshot: demo.snapshot })} label={label} />;
}
