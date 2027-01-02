/** Rules of parking marks, shared by the map and the server. */
import {
  AREA_TOLERANCE_M2,
  DISTANCE_TOLERANCE_M,
  areaOutside,
  overlapArea,
  pointInPolygon,
  polygonArea,
  polygonWithin,
  segmentLengthInside,
  vehicleFootprint,
} from './geometry.ts';
import type { ParkingSpace, Point, Polygon, VehiclePosition, Yard } from './model.ts';

export const CAR_SIZES = {
  small: { length: 4, width: 1.7 },
  medium: { length: 4.5, width: 1.8 },
  large: { length: 5.2, width: 2 },
} as const;
export type CarSize = keyof typeof CAR_SIZES;

/** A virtual space. It is computed from the allowed zones and never stored. */
export const SPACE = { length: 5, width: 2.5 } as const;
const MAX_SPACES = 500;

export const MARK_FRESH_MS = 12 * 60 * 60 * 1000;

/** Fresh marks a resident may keep at once, and saved cars of one member in one yard. */
export const MEMBER_MARKS = 3;
export const MEMBER_CARS = 5;
/** Marks that stand in one yard at once, fresh and old. */
export const YARD_MARKS = 200;

/** True when this account may not make one more mark fresh. Who manages the yard is limited only by the yard. */
export const atOwnLimit = (manages: boolean, ownFresh: number): boolean => !manages && ownFresh >= MEMBER_MARKS;

/**
 * The old marks to close so that one more fits the yard, the oldest first, or null when fresh marks fill it.
 * An old mark stays on the map until its room is needed: an unknown place never turns free by itself.
 */
export function marksToClose(marks: { id: string; fresh: boolean; confirmedAt: number }[]): string[] | null {
  const excess = marks.length + 1 - YARD_MARKS;
  if (excess <= 0) return [];
  const old = marks.filter((mark) => !mark.fresh).sort((a, b) => a.confirmedAt - b.confirmedAt);
  return old.length >= excess ? old.slice(0, excess).map((mark) => mark.id) : null;
}

/**
 * The old marks that a car on this ground replaces, or null when a fresh mark is in the way.
 */
export function displacedMarks(
  shape: Polygon,
  marks: { id: string; shape: Polygon; fresh: boolean }[],
): string[] | null {
  const covered = marks.filter((mark) => carsOverlap(shape, mark.shape));
  return covered.some((mark) => mark.fresh) ? null : covered.map((mark) => mark.id);
}

/** A mark older than this says nothing about the space any more. */
export const isFresh = (confirmedAt: number, now: number): boolean => now - confirmedAt < MARK_FRESH_MS;

export type Placement = Pick<VehiclePosition, 'center' | 'headingDeg'>;

/** True when the car stays inside the boundary and clear of obstacles and barriers. */
export function fitsYard(yard: Yard, shape: Polygon): boolean {
  if (areaOutside(shape, yard.boundary.vertices) > AREA_TOLERANCE_M2) return false;
  if (yard.obstacles.some((o) => overlapArea(shape, o.polygon) > AREA_TOLERANCE_M2)) return false;
  return !yard.barriers.some((b) =>
    b.path.some((p, i) => i > 0 && segmentLengthInside(b.path[i - 1]!, p, shape) > DISTANCE_TOLERANCE_M),
  );
}

/** Two cars cannot share ground. Both shapes must be convex. */
export const carsOverlap = (a: Polygon, b: Polygon): boolean => overlapArea(a, b) > AREA_TOLERANCE_M2;

/** The longest side gives a zone its direction. */
function direction(polygon: Polygon): Point {
  let best = { x: 1, y: 0 };
  let longest = 0;
  for (const [i, a] of polygon.entries()) {
    const b = polygon[(i + 1) % polygon.length]!;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (length > longest) {
      longest = length;
      best = { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
    }
  }
  return best;
}

type Size = Pick<ParkingSpace, 'length' | 'width'>;

/** The car that must fit: of medium size, or smaller in a smaller space. */
const carIn = ({ length, width }: Size): Size => ({
  length: Math.min(length, CAR_SIZES.medium.length),
  width: Math.min(width, CAR_SIZES.medium.width),
});

/** How cars stand in a zone: across a deep strip, along a narrow one. */
function zoneRows(zone: Polygon, size: Size) {
  const u = direction(zone);
  const v = { x: -u.y, y: u.x };
  const across = zone.map((p) => p.x * v.x + p.y * v.y);
  const [near, far] = [Math.min(...across), Math.max(...across)];
  const deep = far - near >= size.length - DISTANCE_TOLERANCE_M;
  // Degrees clockwise from "up" of the direction a parked car looks.
  const forward = deep ? v : u;
  return { u, v, near, far, deep, headingDeg: (Math.atan2(forward.x, -forward.y) * 180) / Math.PI };
}

/** Rows of spaces in one allowed zone. */
function zoneSpaces(yard: Yard, zone: Polygon, size: Size, taken: Polygon[]): Placement[] {
  const { u, v, near, far, deep, headingDeg } = zoneRows(zone, size);
  const along = zone.map((p) => p.x * u.x + p.y * u.y);
  const [from, to] = [Math.min(...along), Math.max(...along)];
  const step = deep ? { a: size.width, d: size.length } : { a: size.length, d: size.width };
  const count = (span: number, step: number) => Math.floor((span + DISTANCE_TOLERANCE_M) / step);
  const columns = count(to - from, step.a);
  const rows = count(far - near, step.d);
  const found: Placement[] = [];
  // A zone can be huge; the cap keeps the loop and the map small.
  for (let row = 0; row < Math.min(rows, MAX_SPACES) && found.length < MAX_SPACES; row++) {
    for (let column = 0; column < Math.min(columns, MAX_SPACES) && found.length < MAX_SPACES; column++) {
      const a = from + (column + 0.5) * step.a;
      const d = near + (row + 0.5) * step.d;
      const center = { x: a * u.x + d * v.x, y: a * u.y + d * v.y };
      const space = { center, headingDeg };
      // Shrunk by a millimetre, so rounding does not push a space out of its own zone.
      const shape = vehicleFootprint({ length: size.length - 0.002, width: size.width - 0.002 }, space);
      if (!polygonWithin(shape, zone)) continue;
      // The space itself may touch a kerb or a wall; the car in it must not.
      if (!fitsYard(yard, vehicleFootprint(carIn(size), space))) continue;
      if (taken.some((other) => carsOverlap(shape, other))) continue;
      taken.push(shape);
      found.push(space);
    }
  }
  return found;
}

/** Places for spaces of one size in the allowed zones, clear of forbidden zones and of what is taken. */
export function zonePlaces(yard: Yard, size: Size, taken: Polygon[] = []): Placement[] {
  const forbidden = yard.parkingZones.filter((z) => z.kind === 'forbidden').map((z) => z.polygon);
  const placed = [...taken];
  return yard.parkingZones
    .filter((z) => z.kind === 'allowed')
    .flatMap((zone) =>
      zoneSpaces(yard, zone.polygon, size, placed).filter((space) => {
        const shape = vehicleFootprint(carIn(size), space);
        return !forbidden.some((area) => overlapArea(shape, area) > AREA_TOLERANCE_M2);
      }),
    )
    .slice(0, MAX_SPACES);
}

export const virtualSpaces = (yard: Yard): Placement[] => zonePlaces(yard, SPACE);

/** The heading of a car in the allowed zone around a point, or null outside all of them. */
export function zoneHeading(yard: Yard, point: Point): number | null {
  const zone = yard.parkingZones.find((z) => z.kind === 'allowed' && pointInPolygon(point, z.polygon) !== 'outside');
  return zone ? zoneRows(zone.polygon, SPACE).headingDeg : null;
}

/** A space of the map: stored in the plan, or virtual and without an ID. */
export type MapSpace = Placement &
  Partial<Pick<ParkingSpace, 'id' | 'label'>> &
  Pick<ParkingSpace, 'kind' | 'length' | 'width'>;

/** The spaces a plan offers. A plan without its own gets virtual ones from the allowed zones. */
export function parkingSpaces(yard: Yard): MapSpace[] {
  if (!yard.parkingSpaces?.length)
    return virtualSpaces(yard).map((space) => ({ ...space, ...SPACE, kind: 'standard' }));
  // A space smaller than a car of medium size is checked by its own size.
  return yard.parkingSpaces.filter((space) => fitsYard(yard, vehicleFootprint(carIn(space), space)));
}

/** The space of the plan that a car covers most. A car between spaces stands in none. */
export function spaceUnder(yard: Yard, car: Polygon): string | null {
  const spaces = yard.parkingSpaces ?? [];
  return spaces[coveredSpaceIndex(spaces, car)]?.id ?? null;
}

/** Same matching rule for stored spaces and the numbered virtual ones on the map. */
export function coveredSpaceIndex(spaces: MapSpace[], car: Polygon): number {
  let best = -1;
  let largest = SPACE_OVERLAP_M2;
  for (const [index, space] of spaces.entries()) {
    const area = overlapArea(car, vehicleFootprint(space, space));
    if (area > largest) [best, largest] = [index, area];
  }
  // Most of the car must be there, not only the largest part of a car that stands across several.
  return largest > polygonArea(car) / 2 ? best : -1;
}

/** A car as the map knows it. */
export type StandingCar = Placement & { length: number; width: number; fresh: boolean };

export type SpaceState = 'free' | 'taken' | 'unknown';

/** Less than this is a wheel over the line, not a car in the space. */
const SPACE_OVERLAP_M2 = 0.5;

export function spaceState(space: Placement, cars: StandingCar[]): SpaceState {
  const shape = vehicleFootprint(CAR_SIZES.medium, space);
  const covering = cars.filter((car) => overlapArea(shape, vehicleFootprint(car, car)) > SPACE_OVERLAP_M2);
  if (!covering.length) return 'free';
  return covering.some((car) => car.fresh) ? 'taken' : 'unknown';
}

/**
 * The place to suggest for a car that was parked before: where it stood last, else the free standard space
 * nearest to that. Ground under any mark, also an old one, is never suggested. Without history there is no
 * suggestion, and the driver shows the place.
 */
export function offerPlace(
  yard: Yard,
  spaces: MapSpace[],
  size: Size,
  cars: StandingCar[],
  last: Placement | null,
): Placement | null {
  if (!last) return null;
  const clear = (place: Placement) => {
    const shape = vehicleFootprint(size, place);
    return fitsYard(yard, shape) && !cars.some((car) => carsOverlap(shape, vehicleFootprint(car, car)));
  };
  if (clear(last)) return last;
  const distance = ({ center }: Placement) => Math.hypot(center.x - last.center.x, center.y - last.center.y);
  const nearest = spaces
    .filter((space) => space.kind === 'standard')
    .sort((a, b) => distance(a) - distance(b))
    .find((space) => spaceState(space, cars) === 'free' && clear(space));
  return nearest ? { center: nearest.center, headingDeg: nearest.headingDeg } : null;
}
