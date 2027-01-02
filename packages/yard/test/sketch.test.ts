import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createYard, sketchOf, type ParkingSpace, type Yard } from '../src/index.ts';

const ID = '00000000-0000-4000-8000-000000000001';
const square = (size: number) => [
  { x: 0, y: 0 },
  { x: size, y: 0 },
  { x: size, y: size },
  { x: 0, y: size },
];
const space = (id: string, x: number, label?: string): ParkingSpace => ({
  id,
  kind: 'standard',
  center: { x, y: 10 },
  headingDeg: 0,
  length: 5,
  width: 2.5,
  ...(label && { label }),
});

test('a sketch keeps the shape to a decimetre and marks trees', () => {
  const yard: Yard = {
    ...createYard(ID, 'Вигаданий двір', square(20.04)),
    obstacles: [
      { id: 'a', kind: 'tree', polygon: square(1.26) },
      { id: 'b', kind: 'building', polygon: square(5) },
    ],
  };
  const sketch = sketchOf(yard)!;
  assert.deepEqual(sketch.boundary, square(20));
  assert.deepEqual(sketch.obstacles, [
    { tree: true, polygon: square(1.3) },
    { tree: false, polygon: square(5) },
  ]);
});

test('a sketch shows the label of a space, or nothing when it has only an order', () => {
  const yard: Yard = {
    ...createYard(ID, 'Вигаданий двір', square(40)),
    parkingSpaces: [space('a', 10, 'Б7'), space('b', 20)],
  };
  assert.deepEqual(
    sketchOf(yard)!.spaces.map(({ label }) => label),
    ['Б7', null],
  );
});

test('a plan with too many corners has no sketch', () => {
  const circle = Array.from({ length: 1501 }, (_, i) => ({
    x: 50 + 40 * Math.cos((i / 1501) * 2 * Math.PI),
    y: 50 + 40 * Math.sin((i / 1501) * 2 * Math.PI),
  }));
  assert.equal(sketchOf(createYard(ID, 'Вигаданий двір', circle)), null);
});
