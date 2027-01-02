/** A small drawing of a plan, by which a person recognizes a yard in a list. */
import { parkingSpaces, type MapSpace } from './parking.ts';
import type { Point, Polygon, Yard } from './model.ts';

export interface YardSketch {
  boundary: Polygon;
  obstacles: { tree: boolean; polygon: Polygon }[];
  /** `label` is null for a space that shows its order number. */
  spaces: (Pick<MapSpace, 'center' | 'headingDeg' | 'length' | 'width'> & { label: string | null })[];
}

/** A plan with more corners than this is not drawn in a list. */
const MAX_CORNERS = 1500;

const decimetres = (value: number) => Math.round(value * 10) / 10;
const rough = ({ x, y }: Point): Point => ({ x: decimetres(x), y: decimetres(y) });

export function sketchOf(yard: Yard): YardSketch | null {
  const polygons = [yard.boundary.vertices, ...yard.obstacles.map((obstacle) => obstacle.polygon)];
  const corners = polygons.reduce((sum, polygon) => sum + polygon.length, 0);
  if (corners > MAX_CORNERS) return null;
  return {
    boundary: yard.boundary.vertices.map(rough),
    obstacles: yard.obstacles.map(({ kind, polygon }) => ({ tree: kind === 'tree', polygon: polygon.map(rough) })),
    spaces: parkingSpaces(yard).map(({ center, headingDeg, length, width, label }) => ({
      center: rough(center),
      headingDeg: Math.round(headingDeg),
      length: decimetres(length),
      width: decimetres(width),
      label: label || null,
    })),
  };
}
