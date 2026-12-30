/**
 * Pure editing operations. Each returns a new Yard and never mutates its input.
 * During a drag, apply the operation to the yard as it was when the drag began.
 * Indexes and ids must exist; a RangeError means a caller mistake.
 */
import { DISTANCE_TOLERANCE_M, segmentOnBoundary } from './geometry.ts';
import { SCHEMA_VERSION } from './model.ts';
import type { Barrier, Entrance, Obstacle, ParkingZone, Point, Polygon, Yard } from './model.ts';

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  depth: number;
}

export function boundsOf(points: Point[]): Bounds {
  let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { x, y } of points) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, depth: maxY - minY };
}

/** Rounds a point to a grid step in metres. A step of 0 keeps it unchanged. */
export function snapPoint(point: Point, step: number): Point {
  if (step <= 0) return point;
  // Dividing by the inverse keeps decimal steps exact: 0.3, not 0.30000000000000004.
  const inverse = 1 / step;
  const snap = (value: number): number => Math.round(value * inverse) / inverse;
  return { x: snap(point.x), y: snap(point.y) };
}

export function rectangle(center: Point, width: number, depth: number): Polygon {
  const [left, right] = [center.x - width / 2, center.x + width / 2];
  const [top, bottom] = [center.y - depth / 2, center.y + depth / 2];
  return [
    { x: left, y: top },
    { x: right, y: top },
    { x: right, y: bottom },
    { x: left, y: bottom },
  ];
}

export function createYard(id: string, name: string, vertices: Polygon): Yard {
  return {
    schemaVersion: SCHEMA_VERSION,
    id,
    name,
    boundary: { vertices },
    entrances: [],
    barriers: [],
    obstacles: [],
    parkingZones: [],
  };
}

export type ObjectList = 'entrances' | 'barriers' | 'obstacles' | 'parkingZones';
export type YardObject = Entrance | Barrier | Obstacle | ParkingZone;

/** First free id such as "tree-3". It is unique among all yard elements. */
export function nextId(yard: Yard, prefix: string): string {
  const used = new Set([yard.id]);
  const { entrances, barriers, obstacles, parkingZones, parkingSpaces = [] } = yard;
  for (const list of [entrances, barriers, obstacles, parkingZones, parkingSpaces]) {
    for (const { id } of list) used.add(id);
  }
  let n = 1;
  while (used.has(`${prefix}-${n}`)) n++;
  return `${prefix}-${n}`;
}

function vertexAt(polygon: Polygon, index: number): Point {
  const vertex = polygon[index];
  if (!vertex) throw new RangeError(`no vertex ${index}`);
  return vertex;
}

/** Position of a point along an edge in metres from its start, and its distance to the edge. */
function project(point: Point, a: Point, b: Point): { along: number; distance: number; length: number } {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const length = Math.hypot(dx, dy);
  if (length === 0) return { along: 0, distance: Math.hypot(point.x - a.x, point.y - a.y), length };
  const along = Math.max(0, Math.min(length, ((point.x - a.x) * dx + (point.y - a.y) * dy) / length));
  const distance = Math.hypot(point.x - a.x - (dx * along) / length, point.y - a.y - (dy * along) / length);
  return { along, distance, length };
}

function pointAlong(a: Point, b: Point, along: number, length: number): Point {
  // The exact end avoids rounding that could leave an opening off the boundary.
  if (along >= length) return { ...b };
  const t = length === 0 ? 0 : along / length;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

export interface EdgePosition {
  edge: number;
  /** Metres from the start of the edge. */
  along: number;
  distance: number;
}

/** Closest place on the boundary, for hit tests and for placing openings. */
export function nearestEdge(polygon: Polygon, point: Point): EdgePosition {
  let best: EdgePosition = { edge: 0, along: 0, distance: Infinity };
  polygon.forEach((a, edge) => {
    const { along, distance } = project(point, a, polygon[(edge + 1) % polygon.length]!);
    if (distance < best.distance) best = { edge, along, distance };
  });
  return best;
}

/** A straight stretch of the boundary: one edge or several collinear ones. */
interface Run {
  from: Point;
  to: Point;
  /** Metres from the start of the run to the start of the requested edge. */
  before: number;
}

// Tighter than the validator, so an opening on the run is always on the boundary.
const STRAIGHT_TOLERANCE_M = DISTANCE_TOLERANCE_M / 10;

function runAt(polygon: Polygon, edge: number): Run {
  const count = polygon.length;
  const at = (index: number): Point => polygon[((index % count) + count) % count]!;
  const [a, b] = [vertexAt(polygon, edge), at(edge + 1)];
  let [first, last] = [edge, edge + 1];
  const continues = (point: Point, previous: Point, sign: number): boolean =>
    Math.abs(offsetFrom(a, b, point)) <= STRAIGHT_TOLERANCE_M &&
    sign * (alongFrom(a, b, point) - alongFrom(a, b, previous)) > 0;
  while (last - first < count - 1 && continues(at(last + 1), at(last), 1)) last++;
  while (last - first < count - 1 && continues(at(first - 1), at(first), -1)) first--;
  const from = at(first);
  return { from, to: at(last), before: Math.hypot(a.x - from.x, a.y - from.y) };
}

/** An opening around a place on an edge, moved and shortened to fit its straight run. */
function openingOnEdge(polygon: Polygon, edge: number, middle: number, width: number): Pick<Entrance, 'start' | 'end'> {
  const { from, to, before } = runAt(polygon, edge);
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const fitted = Math.min(width, length);
  const start = Math.max(0, Math.min(length - fitted, before + middle - fitted / 2));
  return { start: pointAlong(from, to, start, length), end: pointAlong(from, to, start + fitted, length) };
}

/** Opening of the given width on the edge closest to a point. */
export function placeOpening(polygon: Polygon, point: Point, width: number): Pick<Entrance, 'start' | 'end'> {
  const { edge, along } = nearestEdge(polygon, point);
  return openingOnEdge(polygon, edge, along, width);
}

const middleOf = ({ start, end }: Pick<Entrance, 'start' | 'end'>): Point => ({
  x: (start.x + end.x) / 2,
  y: (start.y + end.y) / 2,
});

export const openingWidth = ({ start, end }: Pick<Entrance, 'start' | 'end'>): number =>
  Math.hypot(end.x - start.x, end.y - start.y);

/** Signed distance of a point from the line ab. */
function offsetFrom(a: Point, b: Point, p: Point): number {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  return length === 0 ? Infinity : ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / length;
}

/** Signed distance along the line ab from a. */
function alongFrom(a: Point, b: Point, p: Point): number {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  return length === 0 ? 0 : ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / length;
}

/**
 * Replaces the boundary and keeps openings attached to it. movedFrom maps each
 * new vertex to the old one. An opening that is still on the boundary stays
 * where it is. Otherwise it follows one of its edges at the same distance from
 * the corner that did not move, and becomes narrower only if there is no room.
 */
function withVertices(yard: Yard, vertices: Polygon, movedFrom: number[]): Yard {
  const old = yard.boundary.vertices;
  const same = (p: Point, q: Point): boolean => p.x === q.x && p.y === q.y;
  const entrances = yard.entrances.map((entrance) => {
    const { start, end } = entrance;
    if (!segmentOnBoundary(start, end, old) || segmentOnBoundary(start, end, vertices)) return entrance;

    const middle = middleOf(entrance);
    const width = openingWidth(entrance);
    const options: Pick<Entrance, 'start' | 'end'>[] = [];
    old.forEach((a, edge) => {
      const next = (edge + 1) % old.length;
      const b = old[next]!;
      const at = movedFrom.indexOf(edge);
      if (at < 0 || movedFrom[(at + 1) % vertices.length] !== next) return;
      const isUnder =
        Math.abs(offsetFrom(a, b, start)) <= DISTANCE_TOLERANCE_M &&
        Math.abs(offsetFrom(a, b, end)) <= DISTANCE_TOLERANCE_M &&
        project(start, a, b).along !== project(end, a, b).along;
      if (!isUnder) return;
      const [c, d] = [vertices[at]!, vertices[(at + 1) % vertices.length]!];
      const along = alongFrom(a, b, middle);
      const stretched = Math.hypot(d.x - c.x, d.y - c.y) - Math.hypot(b.x - a.x, b.y - a.y);
      const keepsEnd = !same(c, a) && same(d, b);
      options.push(openingOnEdge(vertices, at, keepsEnd ? along + stretched : along, width));
    });
    // A corner under the opening was removed, so the closest edge is a candidate too.
    if (options.length === 0 || vertices.length < old.length) options.push(placeOpening(vertices, middle, width));
    const shift = (o: Pick<Entrance, 'start' | 'end'>): number =>
      Math.hypot(middleOf(o).x - middle.x, middleOf(o).y - middle.y);
    const best = options.reduce((a, b) => {
      const wider = openingWidth(b) - openingWidth(a);
      if (Math.abs(wider) > DISTANCE_TOLERANCE_M) return wider > 0 ? b : a;
      return shift(b) < shift(a) ? b : a;
    });
    return { ...entrance, ...best };
  });
  return { ...yard, boundary: { vertices }, entrances };
}

const identity = (polygon: Polygon): number[] => polygon.map((_, i) => i);

export function moveVertex(yard: Yard, index: number, to: Point): Yard {
  const { vertices } = yard.boundary;
  vertexAt(vertices, index);
  return withVertices(
    yard,
    vertices.map((v, i) => (i === index ? { ...to } : v)),
    identity(vertices),
  );
}

/**
 * Adds a vertex on an edge. The shape does not change until the vertex is moved.
 * Returns the same yard at a corner, where a vertex already exists.
 */
export function insertVertex(yard: Yard, edge: number, near: Point): Yard {
  const { vertices } = yard.boundary;
  const a = vertexAt(vertices, edge);
  const b = vertices[(edge + 1) % vertices.length]!;
  const { along, length } = project(near, a, b);
  if (along <= DISTANCE_TOLERANCE_M || along >= length - DISTANCE_TOLERANCE_M) return yard;
  const added = pointAlong(a, b, along, length);
  return { ...yard, boundary: { vertices: vertices.toSpliced(edge + 1, 0, added) } };
}

/** Returns undefined for a triangle, which cannot lose a vertex. */
export function removeVertex(yard: Yard, index: number): Yard | undefined {
  const { vertices } = yard.boundary;
  vertexAt(vertices, index);
  if (vertices.length <= 3) return undefined;
  return withVertices(yard, vertices.toSpliced(index, 1), identity(vertices).toSpliced(index, 1));
}

/**
 * Sets the length of side i, from vertex i to i + 1, keeping its direction.
 * "side" shifts the whole next side, so a rectangle stays a rectangle.
 * "vertex" moves only the end vertex and changes the next corner.
 */
export function setSideLength(yard: Yard, side: number, length: number, mode: 'side' | 'vertex' = 'side'): Yard {
  const { vertices } = yard.boundary;
  const a = vertexAt(vertices, side);
  const end = (side + 1) % vertices.length;
  const b = vertices[end]!;
  const current = Math.hypot(b.x - a.x, b.y - a.y);
  if (current === 0 || !(length > 0) || !Number.isFinite(length)) {
    throw new RangeError('side length must be positive and finite');
  }
  const [dx, dy] = [((b.x - a.x) * (length - current)) / current, ((b.y - a.y) * (length - current)) / current];
  const moved = mode === 'side' ? [end, (end + 1) % vertices.length] : [end];
  return withVertices(
    yard,
    vertices.map((v, i) => (moved.includes(i) ? { x: v.x + dx, y: v.y + dy } : v)),
    identity(vertices),
  );
}

export function movePoints(points: Point[], dx: number, dy: number): Point[] {
  return points.map(({ x, y }) => ({ x: x + dx, y: y + dy }));
}

/** Stretches points to a new overall size, keeping the top left corner of their bounds. */
export function resizePoints(points: Point[], width: number, depth: number): Point[] {
  const from = boundsOf(points);
  const scale = (value: number, start: number, old: number, size: number): number =>
    old === 0 ? value : start + ((value - start) * size) / old;
  return points.map(({ x, y }) => ({
    x: scale(x, from.minX, from.width, width),
    y: scale(y, from.minY, from.depth, depth),
  }));
}

/** Moves an object. An entrance slides along the boundary and keeps its width. */
export function moveObject(yard: Yard, list: ObjectList, id: string, dx: number, dy: number): Yard {
  if (dx === 0 && dy === 0) return yard;
  if (list === 'entrances') {
    const move = (entrance: Entrance): Entrance => {
      const middle = middleOf(entrance);
      const target = { x: middle.x + dx, y: middle.y + dy };
      return { ...entrance, ...placeOpening(yard.boundary.vertices, target, openingWidth(entrance)) };
    };
    return { ...yard, entrances: yard.entrances.map((e) => (e.id === id ? move(e) : e)) };
  }
  if (list === 'barriers') {
    return {
      ...yard,
      barriers: yard.barriers.map((b) => (b.id === id ? { ...b, path: movePoints(b.path, dx, dy) } : b)),
    };
  }
  const move = <T extends Obstacle | ParkingZone>(items: T[]): T[] =>
    items.map((item) => (item.id === id ? { ...item, polygon: movePoints(item.polygon, dx, dy) } : item));
  return list === 'obstacles'
    ? { ...yard, obstacles: move(yard.obstacles) }
    : { ...yard, parkingZones: move(yard.parkingZones) };
}

export function removeObject(yard: Yard, list: ObjectList, id: string): Yard {
  const keep = (item: YardObject): boolean => item.id !== id;
  switch (list) {
    case 'entrances':
      return { ...yard, entrances: yard.entrances.filter(keep) };
    case 'barriers':
      return { ...yard, barriers: yard.barriers.filter(keep) };
    case 'obstacles':
      return { ...yard, obstacles: yard.obstacles.filter(keep) };
    case 'parkingZones':
      return { ...yard, parkingZones: yard.parkingZones.filter(keep) };
  }
}
