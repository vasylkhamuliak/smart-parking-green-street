import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  areaOutside,
  findSelfIntersections,
  overlapArea,
  pointInPolygon,
  polygonArea,
  polygonPerimeter,
  polygonWithin,
  segmentLengthInside,
  segmentOnBoundary,
  segmentWithinPolygon,
  sideLengths,
  vehicleFootprint,
} from '../src/geometry.ts';
import type { Point, Polygon } from '../src/model.ts';

const poly = (...pairs: [number, number][]): Polygon => pairs.map(([x, y]) => ({ x, y }));
const move = (polygon: Polygon, by = 10_000): Polygon => polygon.map((p) => ({ x: p.x + by, y: p.y + by }));
const near = (actual: number, expected: number, tolerance = 1e-6): void =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not close to ${expected}`);

const rectangle = poly([0, 0], [4, 0], [4, 3], [0, 3]);
// A U shape: 10 x 10 with a 4 x 6 notch cut from the bottom.
const notched = poly([0, 0], [10, 0], [10, 10], [7, 10], [7, 4], [3, 4], [3, 10], [0, 10]);

test('area, perimeter and sides for both windings, concave and translated', () => {
  for (const shift of [0, 10_000]) {
    for (const shape of [rectangle, [...rectangle].reverse()]) {
      near(polygonArea(move(shape, shift)), 12);
      near(polygonPerimeter(move(shape, shift)), 14);
    }
    near(polygonArea(move(notched, shift)), 76);
    near(polygonPerimeter(move(notched, shift)), 52);
  }
  assert.deepEqual(sideLengths(rectangle), [4, 3, 4, 3]);
});

test('point location on a concave polygon', () => {
  for (const shift of [0, 10_000]) {
    const at = (x: number, y: number) => pointInPolygon({ x: x + shift, y: y + shift }, move(notched, shift));
    assert.equal(at(1, 5), 'inside');
    assert.equal(at(5, 7), 'outside');
    assert.equal(at(3, 4), 'boundary');
    assert.equal(at(10, 10), 'boundary');
    assert.equal(at(5, 4), 'boundary');
    assert.equal(at(0, 5), 'boundary');
    // Rays along the horizontal edge and through reflex corners.
    assert.equal(at(1, 4), 'inside');
    assert.equal(at(-1, 4), 'outside');
    assert.equal(at(-1, 10), 'outside');
  }
  const diamond = poly([0, 2], [2, 0], [4, 2], [2, 4]);
  assert.equal(pointInPolygon({ x: 1, y: 2 }, diamond), 'inside');
  assert.equal(pointInPolygon({ x: -1, y: 2 }, diamond), 'outside');
});

test('self intersections', () => {
  const found = (shape: Polygon) => findSelfIntersections(move(shape)).length > 0;
  assert.deepEqual(findSelfIntersections(poly([0, 0], [4, 4], [4, 0], [0, 4])), [[0, 2]]);
  assert.ok(found(poly([0, 0], [6, 0], [6, 4], [3, 0], [0, 4])), 'vertex touching a distant edge');
  assert.ok(found(poly([0, 0], [4, 0], [4, 4], [4, 2], [0, 4])), 'spike');
  assert.ok(found(poly([0, 0], [6, 0], [6, 4], [4, 4], [4, 0], [2, 0], [2, 4], [0, 4])), 'collinear overlap');
  assert.ok(!found(poly([0, 0], [2, 0], [4, 0], [4, 4], [0, 4])), 'straight vertex is legal');
  assert.ok(!found(notched));
});

test('heading 0 points up and rotation is clockwise', () => {
  const size = { length: 4, width: 2 };
  const front = (headingDeg: number): Point => {
    const [left, right] = vehicleFootprint(size, { center: { x: 0, y: 0 }, headingDeg });
    return { x: (left!.x + right!.x) / 2, y: (left!.y + right!.y) / 2 };
  };
  const expected: [number, number, number][] = [
    [0, 0, -2],
    [90, 2, 0],
    [45, Math.SQRT2, -Math.SQRT2],
    [-90, -2, 0],
    [450, 2, 0],
  ];
  for (const [heading, x, y] of expected) {
    near(front(heading).x, x);
    near(front(heading).y, y);
    near(polygonArea(vehicleFootprint(size, { center: { x: 5, y: 5 }, headingDeg: heading })), 8);
  }
});

test('area outside the boundary', () => {
  const car = (x: number, y: number) => vehicleFootprint({ length: 4, width: 2 }, { center: { x, y }, headingDeg: 0 });
  for (const shape of [notched, [...notched].reverse()]) {
    near(areaOutside(car(1, 5), shape), 0);
    near(areaOutside(car(9, 2), shape), 0);
    near(areaOutside(car(20, 20), shape), 8);
    // The notch enters the car while all four corners stay inside.
    const wide = vehicleFootprint({ length: 6, width: 2 }, { center: { x: 5, y: 5 }, headingDeg: 90 });
    assert.ok(wide.every((corner) => pointInPolygon(corner, shape) === 'inside'));
    near(areaOutside(wide, shape), 8);
    near(areaOutside(move(wide), move(shape)), 8);
  }
  const spike = poly([0, 0], [10, 0], [10, 10], [5.1, 10], [5, 1], [4.9, 10], [0, 10]);
  assert.ok(areaOutside(car(5, 5), spike) > 0.1);
});

test('overlaps and segment lengths', () => {
  near(overlapArea(rectangle, poly([4, 0], [6, 0], [6, 3], [4, 3])), 0);
  near(overlapArea(rectangle, poly([3, 2], [6, 2], [6, 5], [3, 5])), 1);
  near(segmentLengthInside({ x: -1, y: 1 }, { x: 9, y: 1 }, rectangle), 4, 1e-5);
  near(segmentLengthInside({ x: 1, y: 1 }, { x: 2, y: 1 }, rectangle), 1, 1e-5);
  near(segmentLengthInside({ x: -1, y: 0 }, { x: 9, y: 0 }, rectangle), 0);
  near(segmentLengthInside({ x: 4, y: -1 }, { x: 4, y: 5 }, [...rectangle].reverse()), 0);
});

test('containment and boundary segments', () => {
  for (const shift of [0, 10_000]) {
    const outer = move(notched, shift);
    const [a, b, c, d, e, f] = move(poly([1, 2], [9, 2], [1, 7], [9, 7], [3, 4], [7, 4]), shift);
    assert.ok(segmentWithinPolygon(a!, b!, outer));
    assert.ok(!segmentWithinPolygon(c!, d!, outer));
    assert.ok(segmentWithinPolygon(e!, f!, outer));
    assert.ok(polygonWithin(outer, outer));
    assert.ok(!polygonWithin(move(poly([1, 5], [9, 5], [9, 6], [1, 6]), shift), outer));
  }
  const split = poly([0, 0], [2, 0], [3, 0], [6, 0], [6, 4], [0, 4]);
  assert.ok(segmentOnBoundary({ x: 1, y: 0 }, { x: 5, y: 0 }, split));
  assert.ok(!segmentOnBoundary({ x: 5, y: 0 }, { x: 6, y: 1 }, split));
  assert.ok(!segmentOnBoundary({ x: 3, y: 4 }, { x: 3, y: 0 }, split));
});

test('areaOutside agrees with dense point sampling on random polygons', () => {
  let seed = 12345;
  const random = (): number => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };
  // Independent even-odd test, deliberately not the library one.
  const contains = (x: number, y: number, shape: Polygon): boolean =>
    shape.reduce((inside, a, i) => {
      const b = shape[(i + 1) % shape.length]!;
      return a.y > y !== b.y > y && x < a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y) ? !inside : inside;
    }, false);

  const steps = 200;
  for (let run = 0; run < 40; run++) {
    const count = 6 + Math.floor(random() * 8);
    const shape = Array.from({ length: count }, (_, i) => {
      const angle = ((i + random() * 0.8) / count) * 2 * Math.PI;
      const radius = 2 + random() * 8;
      return { x: radius * Math.cos(angle), y: radius * Math.sin(angle) };
    });
    if (run % 2) shape.reverse();
    const size = { length: 2 + random() * 5, width: 1 + random() * 3 };
    const center = { x: random() * 12 - 6, y: random() * 12 - 6 };
    const car = vehicleFootprint(size, { center, headingDeg: random() * 360 });
    const [frontLeft, frontRight, , rearLeft] = car as [Point, Point, Point, Point];
    let outside = 0;
    for (let i = 0; i < steps; i++) {
      for (let j = 0; j < steps; j++) {
        const u = (i + 0.5) / steps;
        const v = (j + 0.5) / steps;
        const x = frontLeft.x + (frontRight.x - frontLeft.x) * u + (rearLeft.x - frontLeft.x) * v;
        const y = frontLeft.y + (frontRight.y - frontLeft.y) * u + (rearLeft.y - frontLeft.y) * v;
        if (!contains(x, y, shape)) outside++;
      }
    }
    near(areaOutside(car, shape), (outside / steps ** 2) * size.length * size.width, 0.1);
  }
});

test('a segment across a notch is neither within nor on the boundary', () => {
  const boundary = poly([0, 0], [1, 4], [2, 0.0000015], [10, 0], [10, 10], [0, 10]);
  for (const shift of [0, 10_000]) {
    for (const shape of [boundary, [...boundary].reverse()]) {
      const moved = move(shape, shift);
      const [from, to] = move(poly([0, 0], [10, 0]), shift) as [Point, Point];
      for (const [a, b] of [
        [from, to],
        [to, from],
      ] as const) {
        assert.equal(segmentWithinPolygon(a, b, moved), false);
        assert.equal(segmentOnBoundary(a, b, moved), false);
      }
    }
  }
});

test('a degenerate footprint overlaps nothing', () => {
  const thin = vehicleFootprint({ length: 4, width: 1e-16 }, { center: { x: 2, y: 1 }, headingDeg: 0 });
  const collapsed = vehicleFootprint({ length: 4, width: 2 }, { center: { x: 1e20, y: 1 }, headingDeg: 0 });
  for (const footprint of [thin, collapsed]) {
    assert.equal(overlapArea(footprint, rectangle), 0);
    assert.equal(areaOutside(footprint, rectangle), 0);
    assert.equal(segmentLengthInside({ x: -1, y: 1 }, { x: 9, y: 1 }, footprint), 0);
  }
});

test('length inside is kept at shallow angles', () => {
  const square = poly([0, 0], [10, 0], [10, 10], [0, 10]);
  for (const shape of [square, [...square].reverse()]) {
    near(segmentLengthInside({ x: 0, y: 0 }, { x: 10, y: 0.000002 }, shape), 10);
  }
});
