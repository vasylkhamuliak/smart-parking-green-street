import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  CAR_SIZES,
  MARK_FRESH_MS,
  SPACE,
  carsOverlap,
  createYard,
  fitsYard,
  isFresh,
  spaceState,
  vehicleFootprint,
  virtualSpaces,
  type Yard,
} from '../src/index.ts';

const demo: Yard = JSON.parse(readFileSync(new URL('../fixtures/valid/demo.json', import.meta.url), 'utf8')).yard;
const rect = (x: number, y: number, width: number, depth: number) => [
  { x, y },
  { x: x + width, y },
  { x: x + width, y: y + depth },
  { x, y: y + depth },
];
const yard = (changes: Partial<Yard> = {}): Yard => ({
  ...createYard('yard', 'Вигаданий двір', rect(0, 0, 30, 20)),
  ...changes,
});
const car = (x: number, y: number, headingDeg = 0) =>
  vehicleFootprint(CAR_SIZES.medium, { center: { x, y }, headingDeg });

test('a mark is fresh for twelve hours', () => {
  assert.equal(isFresh(1000, 1000), true);
  assert.equal(isFresh(1000, 1000 + MARK_FRESH_MS - 1), true);
  assert.equal(isFresh(1000, 1000 + MARK_FRESH_MS), false);
});

test('a car must stay inside and clear of buildings and barriers', () => {
  const place = yard({
    obstacles: [{ id: 'b', kind: 'building', polygon: rect(10, 10, 5, 5) }],
    barriers: [
      {
        id: 'f',
        kind: 'fence',
        path: [
          { x: 20, y: 0 },
          { x: 20, y: 8 },
        ],
      },
    ],
  });
  assert.equal(fitsYard(place, car(5, 5)), true);
  assert.equal(fitsYard(place, car(0.5, 5)), false, 'over the boundary');
  assert.equal(fitsYard(place, car(11, 11)), false, 'over a building');
  assert.equal(fitsYard(place, car(20, 4)), false, 'across a fence');
  assert.equal(carsOverlap(car(5, 5), car(5.5, 5)), true);
  assert.equal(carsOverlap(car(5, 5), car(6.8, 5)), false, 'side by side');
});

test('a deep strip holds cars across, a narrow one along', () => {
  const across = virtualSpaces(yard({ parkingZones: [{ id: 'z', kind: 'allowed', polygon: rect(2, 2, 10, 5) }] }));
  assert.equal(across.length, 4);
  const along = virtualSpaces(yard({ parkingZones: [{ id: 'z', kind: 'allowed', polygon: rect(2, 2, 15, 3) }] }));
  assert.equal(along.length, 3);
  assert.equal(Math.abs(along[0]!.headingDeg), 90);
  assert.deepEqual(
    virtualSpaces(yard({ parkingZones: [{ id: 'z', kind: 'allowed', polygon: rect(2, 2, 2, 2) }] })),
    [],
  );
  assert.equal(SPACE.width, 2.5);
});

test('spaces avoid forbidden areas, obstacles and each other', () => {
  const zone = { id: 'z', kind: 'allowed' as const, polygon: rect(0, 0, 10, 5) };
  assert.equal(virtualSpaces(yard({ parkingZones: [zone, { ...zone, id: 'again' }] })).length, 4);
  assert.equal(
    virtualSpaces(yard({ parkingZones: [zone, { id: 'x', kind: 'forbidden', polygon: rect(0, 0, 4, 5) }] })).length,
    2,
  );
  assert.equal(
    virtualSpaces(yard({ parkingZones: [zone], obstacles: [{ id: 'p', kind: 'pole', polygon: rect(1, 2, 0.4, 0.4) }] }))
      .length,
    3,
  );
});

test('the demo yard has spaces that all fit and do not overlap', () => {
  const shapes = virtualSpaces(demo).map((s) => vehicleFootprint(CAR_SIZES.medium, s));
  assert.ok(shapes.length >= 20);
  for (const [i, shape] of shapes.entries()) {
    assert.equal(fitsYard(demo, shape), true);
    assert.ok(shapes.slice(i + 1).every((other) => !carsOverlap(shape, other)));
  }
});

test('a space is taken, unknown or free by the cars over it', () => {
  const space = { center: { x: 5, y: 5 }, headingDeg: 0 };
  const standing = { ...space, ...CAR_SIZES.medium, fresh: true };
  assert.equal(spaceState(space, []), 'free');
  assert.equal(spaceState(space, [standing]), 'taken');
  assert.equal(spaceState(space, [{ ...standing, fresh: false }]), 'unknown');
  assert.equal(spaceState(space, [{ ...standing, center: { x: 7.5, y: 5 } }]), 'free');
});
