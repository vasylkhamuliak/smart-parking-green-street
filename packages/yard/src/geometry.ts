/** Pure geometry on the yard conventions described in model.ts. */
import type { Point, Polygon, Vehicle, VehiclePosition } from './model.ts';

/**
 * Distance in metres below which points and lines are treated as touching.
 * One micrometre is far finer than any survey, yet far above the rounding
 * error of doubles (about 2e-12 m at coordinates of 10 km).
 */
export const DISTANCE_TOLERANCE_M = 1e-6;

/**
 * Area in square metres below which an overlap or a polygon counts as nothing.
 * One square centimetre is below survey accuracy and above clipping noise.
 */
export const AREA_TOLERANCE_M2 = 1e-4;

export type PointLocation = 'inside' | 'boundary' | 'outside';

const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
const cross = (a: Point, b: Point): number => a.x * b.y - a.y * b.x;
const dot = (a: Point, b: Point): number => a.x * b.x + a.y * b.y;
const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);
const lerp = (a: Point, b: Point, t: number): Point => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});

function edges(polygon: Polygon): [Point, Point][] {
  return polygon.map((a, i) => [a, polygon[(i + 1) % polygon.length]!]);
}

// Coordinates are taken relative to the first vertex so that precision does not
// depend on how far the yard is from the origin.
function signedArea(polygon: Polygon): number {
  const origin = polygon[0];
  if (!origin) return 0;
  let twice = 0;
  for (const [a, b] of edges(polygon)) twice += cross(sub(a, origin), sub(b, origin));
  return twice / 2;
}

export function polygonArea(polygon: Polygon): number {
  return Math.abs(signedArea(polygon));
}

/** Side i goes from vertex i to vertex i + 1, wrapping at the end. */
export function sideLengths(polygon: Polygon): number[] {
  return edges(polygon).map(([a, b]) => distance(a, b));
}

export function polygonPerimeter(polygon: Polygon): number {
  return sideLengths(polygon).reduce((sum, length) => sum + length, 0);
}

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const d = sub(b, a);
  const lengthSq = dot(d, d);
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, dot(sub(p, a), d) / lengthSq));
  return distance(p, lerp(a, b, t));
}

export function pointInPolygon(point: Point, polygon: Polygon): PointLocation {
  let inside = false;
  for (const [a, b] of edges(polygon)) {
    if (distanceToSegment(point, a, b) <= DISTANCE_TOLERANCE_M) return 'boundary';
    // The half-open rule counts a vertex once and skips horizontal edges.
    if (a.y > point.y !== b.y > point.y) {
      const x = a.x + ((point.y - a.y) / (b.y - a.y)) * (b.x - a.x);
      if (x > point.x) inside = !inside;
    }
  }
  return inside ? 'inside' : 'outside';
}

/** Which side of line ab the point is on: -1, 0 (within tolerance) or 1. */
function side(a: Point, b: Point, p: Point): number {
  const d = sub(b, a);
  const offset = cross(d, sub(p, a)) / Math.hypot(d.x, d.y);
  return Math.abs(offset) <= DISTANCE_TOLERANCE_M ? 0 : Math.sign(offset);
}

/** True when the segments cross at a point interior to both of them. */
function segmentsCross(a: Point, b: Point, c: Point, d: Point): boolean {
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

function segmentsTouch(a: Point, b: Point, c: Point, d: Point): boolean {
  return (
    segmentsCross(a, b, c, d) ||
    distanceToSegment(a, c, d) <= DISTANCE_TOLERANCE_M ||
    distanceToSegment(b, c, d) <= DISTANCE_TOLERANCE_M ||
    distanceToSegment(c, a, b) <= DISTANCE_TOLERANCE_M ||
    distanceToSegment(d, a, b) <= DISTANCE_TOLERANCE_M
  );
}

/**
 * Pairs of edge indexes that cross, touch or overlap. Adjacent edges are
 * reported only when they fold back on each other.
 */
export function findSelfIntersections(polygon: Polygon): [number, number][] {
  const all = edges(polygon);
  const found: [number, number][] = [];
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      const [a, b] = all[i]!;
      const [c, d] = all[j]!;
      let hit: boolean;
      if (j === i + 1 || (i === 0 && j === all.length - 1)) {
        const [shared, u, v] = j === i + 1 ? [b, a, d] : [a, b, c];
        hit =
          distanceToSegment(u, shared, v) <= DISTANCE_TOLERANCE_M ||
          distanceToSegment(v, shared, u) <= DISTANCE_TOLERANCE_M;
      } else {
        hit = segmentsTouch(a, b, c, d);
      }
      if (hit) found.push([i, j]);
    }
  }
  return found;
}

/** Corners in order: front left, front right, rear right, rear left. */
export function vehicleFootprint(
  vehicle: Pick<Vehicle, 'length' | 'width'>,
  position: Pick<VehiclePosition, 'center' | 'headingDeg'>,
): Polygon {
  const angle = ((position.headingDeg % 360) * Math.PI) / 180;
  const forward = { x: Math.sin(angle), y: -Math.cos(angle) };
  const right = { x: Math.cos(angle), y: Math.sin(angle) };
  const corner = (along: number, across: number): Point => ({
    x: position.center.x + (forward.x * along * vehicle.length) / 2 + (right.x * across * vehicle.width) / 2,
    y: position.center.y + (forward.y * along * vehicle.length) / 2 + (right.y * across * vehicle.width) / 2,
  });
  return [corner(1, -1), corner(1, 1), corner(-1, 1), corner(-1, -1)];
}

/** Sutherland-Hodgman clipping of any simple polygon by a convex one. */
function clipByConvex(subject: Polygon, convex: Polygon): Polygon {
  const orientation = Math.sign(signedArea(convex));
  let output = subject;
  for (const [a, b] of edges(convex)) {
    const edge = sub(b, a);
    const depth = (p: Point): number => orientation * cross(edge, sub(p, a));
    const next: Point[] = [];
    for (const [p, q] of edges(output)) {
      const dp = depth(p);
      const dq = depth(q);
      if (dp >= 0) next.push(p);
      if (dp >= 0 !== dq >= 0) next.push(lerp(p, q, dp / (dp - dq)));
    }
    output = next;
  }
  return output;
}

// Thinner than the distance tolerance, or not a number: its winding is unknown,
// so clipping by it would keep everything.
function isDegenerate(footprint: Polygon): boolean {
  const longest = Math.max(0, ...sideLengths(footprint));
  return !(polygonArea(footprint) > DISTANCE_TOLERANCE_M * longest);
}

/** Area shared by a convex footprint and any simple polygon. */
export function overlapArea(footprint: Polygon, polygon: Polygon): number {
  return isDegenerate(footprint) ? 0 : polygonArea(clipByConvex(polygon, footprint));
}

/** Part of a convex footprint that lies outside a simple polygon. */
export function areaOutside(footprint: Polygon, polygon: Polygon): number {
  if (isDegenerate(footprint)) return 0;
  const clipped = signedArea(clipByConvex(polygon, footprint));
  // Clipping keeps the winding of the subject, including its bridging edges.
  const inside = clipped * Math.sign(signedArea(polygon));
  return Math.max(0, polygonArea(footprint) - inside);
}

/**
 * Length of segment ab inside a convex footprint. A segment that stays within
 * the tolerance of one side, or beyond it, only touches and has no length inside.
 */
export function segmentLengthInside(a: Point, b: Point, footprint: Polygon): number {
  if (isDegenerate(footprint)) return 0;
  const orientation = Math.sign(signedArea(footprint));
  let from = 0;
  let to = 1;
  for (const [p, q] of edges(footprint)) {
    const edge = sub(q, p);
    const length = Math.hypot(edge.x, edge.y);
    const depth = (point: Point): number => (orientation * cross(edge, sub(point, p))) / length;
    const da = depth(a);
    const db = depth(b);
    if (da <= DISTANCE_TOLERANCE_M && db <= DISTANCE_TOLERANCE_M) return 0;
    if (da < 0) from = Math.max(from, da / (da - db));
    if (db < 0) to = Math.min(to, da / (da - db));
  }
  return Math.max(0, to - from) * distance(a, b);
}

type Interval = [from: number, to: number];

/** Values of t in [0, 1] for which start + t * step lies within [min, max]. */
function solveLinear(start: number, step: number, min: number, max: number): Interval | undefined {
  if (step === 0) return start >= min && start <= max ? [0, 1] : undefined;
  const first = (min - start) / step;
  const second = (max - start) / step;
  const from = Math.max(0, Math.min(first, second));
  const to = Math.min(1, Math.max(first, second));
  return from <= to ? [from, to] : undefined;
}

/**
 * Part of segment ab within the tolerance of edge pq, as a range of the segment
 * parameter. The neighbourhood of an edge is convex (a strip with two round
 * ends), so the range is a single interval.
 */
function contactInterval(a: Point, b: Point, p: Point, q: Point): Interval | undefined {
  const d = sub(b, a);
  const lengthSq = dot(d, d);
  const parts: (Interval | undefined)[] = [];
  for (const end of [p, q]) {
    const f = sub(a, end);
    const offset = cross(f, d) / Math.sqrt(lengthSq);
    const reachSq = DISTANCE_TOLERANCE_M ** 2 - offset ** 2;
    if (reachSq >= 0) {
      const closest = -dot(f, d) / lengthSq;
      const half = Math.sqrt(reachSq / lengthSq);
      parts.push(solveLinear(-closest, 1, -half, half));
    }
  }
  const e = sub(q, p);
  const length = Math.hypot(e.x, e.y);
  if (length > 0) {
    const f = sub(a, p);
    const along = solveLinear(dot(f, e) / length, dot(d, e) / length, 0, length);
    const across = solveLinear(cross(e, f) / length, cross(e, d) / length, -DISTANCE_TOLERANCE_M, DISTANCE_TOLERANCE_M);
    if (along && across) {
      const from = Math.max(along[0], across[0]);
      const to = Math.min(along[1], across[1]);
      if (from <= to) parts.push([from, to]);
    }
  }
  const found = parts.filter((part) => part !== undefined);
  if (found.length === 0) return undefined;
  return [Math.min(...found.map(([from]) => from)), Math.max(...found.map(([, to]) => to))];
}

/** Stretches of segment ab that have no contact with the polygon edges. */
function freeGaps(a: Point, b: Point, polygon: Polygon): Interval[] {
  const contacts = edges(polygon)
    .map(([p, q]) => contactInterval(a, b, p, q))
    .filter((interval) => interval !== undefined)
    .sort((x, y) => x[0] - y[0]);
  const gaps: Interval[] = [];
  let covered = 0;
  for (const [from, to] of contacts) {
    if (from > covered) gaps.push([covered, from]);
    covered = Math.max(covered, to);
  }
  if (covered < 1) gaps.push([covered, 1]);
  return gaps;
}

const isPoint = (a: Point, b: Point): boolean => distance(a, b) <= DISTANCE_TOLERANCE_M;

/** True when the whole segment is inside the polygon or on its boundary. */
export function segmentWithinPolygon(a: Point, b: Point, polygon: Polygon): boolean {
  if (isPoint(a, b)) return pointInPolygon(a, polygon) !== 'outside';
  // A gap cannot cross the boundary, so one point decides which side it is on.
  return freeGaps(a, b, polygon).every(
    ([from, to]) => pointInPolygon(lerp(a, b, (from + to) / 2), polygon) !== 'outside',
  );
}

/** True when the whole segment follows the boundary, possibly over several edges. */
export function segmentOnBoundary(a: Point, b: Point, polygon: Polygon): boolean {
  if (isPoint(a, b)) return pointInPolygon(a, polygon) === 'boundary';
  return freeGaps(a, b, polygon).length === 0;
}

export function polygonWithin(inner: Polygon, outer: Polygon): boolean {
  return edges(inner).every(([a, b]) => segmentWithinPolygon(a, b, outer));
}
