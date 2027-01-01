import { pointInPolygon, vehicleFootprint, type Placement, type Point } from '@spgs/yard';

type Rectangle = Placement & { length: number; width: number };
export type Target = { space: number } | { mark: string } | { point: Point };

/** Roof, side and ground of a car: a tap on any of them hits the car. */
const CAR_HEIGHTS_M = [1.4, 0.7, 0];

const covers = (shape: Rectangle, point: Point) => pointInPolygon(point, vehicleFootprint(shape, shape)) !== 'outside';

/**
 * What a tap on the 3D view points at. `pointAt` gives the spot under the finger on a level above the ground.
 * `spaces` are those a tap may choose, each with its number in the whole list.
 */
export function tapTarget(
  pointAt: (height: number) => Point | null,
  marks: readonly (Rectangle & { id: string })[],
  spaces: readonly (Rectangle & { index: number })[],
): Target | null {
  for (const height of CAR_HEIGHTS_M) {
    const point = pointAt(height);
    const mark = point && marks.find((item) => covers(item, point));
    if (mark) return { mark: mark.id };
  }
  const ground = pointAt(0);
  if (!ground) return null;
  const space = spaces.find((item) => covers(item, ground));
  if (space) return { space: space.index };
  return { point: { x: Math.round(ground.x * 100) / 100, y: Math.round(ground.y * 100) / 100 } };
}
