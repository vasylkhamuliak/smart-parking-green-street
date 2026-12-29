import { boundsOf, pointInPolygon, type Point } from '@spgs/yard';

export interface Box {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}
export interface Placed extends Point {
  width: number;
  /** A car lies under the label, so the text needs a solid plate. */
  covered: boolean;
}

const HEIGHT = 20;
// The middle first, then the edges and corners. Fractions of the free space inside the shape.
const spots = [
  [0.5, 0.5],
  [0.5, 0],
  [0.5, 1],
  [0, 0.5],
  [1, 0.5],
  [0, 0],
  [1, 0],
  [0, 1],
  [1, 1],
] as const;

export const labelWidth = (text: string) => text.length * 8 + 14;

/** Finds a place for a label inside a shape, away from cars. All values are in screen pixels. */
export function placeLabel(shape: Point[], text: string, cars: Box[]): Placed | undefined {
  const b = boundsOf(shape);
  const width = labelWidth(text);
  if (b.width < width || b.depth < HEIGHT + 8) return;
  const near = cars.filter(
    (c) => c.maxX > b.minX && c.minX < b.minX + b.width && c.maxY > b.minY && c.minY < b.minY + b.depth,
  );
  const middle = { x: b.minX + b.width / 2, y: b.minY + b.depth / 2 };
  if (!near.length) return { ...middle, width, covered: false };
  for (const [fx, fy] of spots) {
    const left = b.minX + 4 + (b.width - 8 - width) * fx;
    const top = b.minY + 4 + (b.depth - 8 - HEIGHT) * fy;
    const box = { minX: left, minY: top, maxX: left + width, maxY: top + HEIGHT };
    if (near.some((c) => c.maxX > box.minX && c.minX < box.maxX && c.maxY > box.minY && c.minY < box.maxY)) continue;
    const corners = [box.minX, box.maxX].flatMap((x) => [box.minY, box.maxY].map((y) => ({ x, y })));
    if (corners.some((p) => pointInPolygon(p, shape) === 'outside')) continue;
    return { x: left + width / 2, y: top + HEIGHT / 2, width, covered: false };
  }
  return { ...middle, width, covered: true };
}
