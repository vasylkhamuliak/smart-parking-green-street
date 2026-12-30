/** Spaces to add to a plan: a row drawn along a line, or all that the allowed zones hold. */
import { AREA_TOLERANCE_M2, overlapArea, vehicleFootprint } from './geometry.ts';
import type { ParkingSpace, Point, Yard } from './model.ts';
import { carsOverlap, fitsYard, zonePlaces } from './parking.ts';

/** How a car stands against the line: along it, at 45 degrees or across it. */
export const ROW_ANGLES = [0, 45, 90] as const;
export type RowAngle = (typeof ROW_ANGLES)[number];

/** Longest row. The list of a plan is bounded anyway. */
const ROW_LIMIT = 200;
/** Spaces with a common side must not count as overlapping by rounding. */
const SHRINK_M = 0.002;

export type RowOptions = Pick<ParkingSpace, 'kind' | 'width' | 'length'> & {
  angle: RowAngle;
  /** Puts the row on the other side of the line than the one with more room. */
  flip: boolean;
};

export type RowSpace = Omit<ParkingSpace, 'id'>;

const shapeOf = ({ center, headingDeg, length, width }: RowSpace) =>
  vehicleFootprint({ length: length - SHRINK_M, width: width - SHRINK_M }, { center, headingDeg });

/** Spaces that fit on one side of the line, clear of obstacles, forbidden zones and each other. */
function sideSpaces(yard: Yard, start: Point, end: Point, options: RowOptions, side: 1 | -1): RowSpace[] {
  const { angle, width, length, kind } = options;
  const span = Math.hypot(end.x - start.x, end.y - start.y);
  if (!(span > 0 && width > 0 && length > 0)) return [];
  const u = { x: (end.x - start.x) / span, y: (end.y - start.y) / span };
  const n = { x: -u.y * side, y: u.x * side };
  const diagonal = (length + width) / Math.SQRT2;
  // Along the line: the room of one space, the step to the next and the distance of the centre from the line.
  const [along, step, depth] =
    angle === 90
      ? [width, width, length / 2]
      : angle === 0
        ? [length, length, width / 2]
        : [diagonal, width * Math.SQRT2, diagonal / 2];
  const forward = angle === 90 ? n : angle === 0 ? u : { x: (u.x + n.x) / Math.SQRT2, y: (u.y + n.y) / Math.SQRT2 };
  const headingDeg = Math.round((Math.atan2(forward.x, -forward.y) * 1800) / Math.PI) / 10;
  const count = Math.min(ROW_LIMIT, Math.max(0, Math.floor((span - along + 1e-6) / step) + 1));
  const taken = [
    ...yard.parkingZones.filter((zone) => zone.kind === 'forbidden').map((zone) => zone.polygon),
    ...(yard.parkingSpaces ?? []).map(shapeOf),
  ];
  const found: RowSpace[] = [];
  for (let i = 0; i < count; i++) {
    const d = along / 2 + i * step;
    const center = {
      x: round(start.x + u.x * d + n.x * depth, 1000),
      y: round(start.y + u.y * d + n.y * depth, 1000),
    };
    const space = { kind, center, headingDeg, length, width };
    const shape = shapeOf(space);
    if (!fitsYard(yard, shape)) continue;
    if (taken.some((other) => overlapArea(shape, other) > AREA_TOLERANCE_M2)) continue;
    if (found.some((other) => carsOverlap(shape, shapeOf(other)))) continue;
    found.push(space);
  }
  return found;
}

const round = (value: number, per: number) => Math.round(value * per) / per;

/** Spaces of one size and kind that the allowed zones still have room for. */
export function suggestSpaces(yard: Yard, { kind, width, length }: Omit<RowOptions, 'angle' | 'flip'>): RowSpace[] {
  const taken = (yard.parkingSpaces ?? []).map(shapeOf);
  const found: RowSpace[] = [];
  for (const { center, headingDeg } of zonePlaces(yard, { width, length }, taken)) {
    const space = {
      kind,
      center: { x: round(center.x, 1000), y: round(center.y, 1000) },
      headingDeg: round(headingDeg, 10),
      length,
      width,
    };
    // Virtual places only need room for the car. Validate the entire rounded bay before saving it.
    const shape = shapeOf(space);
    if (!fitsYard(yard, shape) || taken.some((other) => carsOverlap(shape, other))) continue;
    taken.push(shape);
    found.push(space);
  }
  return found;
}

export function rowSpaces(yard: Yard, start: Point, end: Point, options: RowOptions): RowSpace[] {
  const first = sideSpaces(yard, start, end, options, 1);
  const second = sideSpaces(yard, start, end, options, -1);
  const [roomy, other] = second.length > first.length ? [second, first] : [first, second];
  return options.flip ? other : roomy;
}
