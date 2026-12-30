import preview from '@spgs/yard/demo.json';
import { parseYardDocument, vehicleFootprint, type ParkingSnapshot, type Point, type Yard } from '@spgs/yard';

const parsed = parseYardDocument(preview);
if (!parsed.ok) throw new Error('Invalid demo yard');
const demo = parsed.document;

/** Heights in metres, only for the look of the model. */
const heights = { building: 7, tree: 3.5, pole: 4, other: 0.6, car: 1.5 };
type Material = keyof typeof heights | 'visitor';

const project = ({ x, y }: Point, height = 0) => ({ x: (x - y) * 0.866, y: (x + y) * 0.5 - height });
const points = (list: Point[]) => list.map(({ x, y }) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
const flat = (list: Point[], height = 0) => points(list.map((point) => project(point, height)));
/** Grows towards the viewer. */
const depth = (list: Point[]) => list.reduce((sum, { x, y }) => sum + x + y, 0) / list.length;

function Solid({ outline, height, material }: { outline: Point[]; height: number; material: Material }) {
  const walls = outline
    .map((from, i) => [from, outline[(i + 1) % outline.length]!] as const)
    .sort((a, b) => depth([...a]) - depth([...b]));
  return (
    <g className={'model-' + material}>
      {walls.map(([from, to], i) => (
        <polygon
          key={i}
          className={Math.abs(from.x - to.x) > Math.abs(from.y - to.y) ? 'model-lit' : 'model-shade'}
          points={points([project(from), project(to), project(to, height), project(from, height)])}
        />
      ))}
      <polygon className="model-top" points={flat(outline, height)} />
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
  const view = [left, top, Math.max(...xs) + 1 - left, Math.max(...ys) + 2.5 - top].join(' ');

  return (
    <svg className="home-plan" viewBox={view} role="img" aria-label={label}>
      <polygon className="model-base" points={points(ground.map(({ x, y }) => ({ x, y: y + 1.4 })))} />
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
