import { expect, test } from 'vitest';
import { rectangle } from '@spgs/yard';
import { labelWidth, placeLabel } from '../src/editor/labels';

const zone = rectangle({ x: 100, y: 50 }, 200, 100);
const car = (minX: number, minY: number, maxX: number, maxY: number) => ({ minX, minY, maxX, maxY });

test('a label without cars stays in the middle', () => {
  expect(placeLabel(zone, 'Гості', [])).toEqual({ x: 100, y: 50, width: labelWidth('Гості'), covered: false });
  expect(placeLabel(zone, 'Гості', [car(500, 0, 600, 90)])).toMatchObject({ x: 100, y: 50 });
});

test('a label moves away from a car in the middle', () => {
  const placed = placeLabel(zone, 'Гості', [car(60, 30, 140, 70)])!;
  expect(placed.covered).toBe(false);
  expect(placed.y).toBeLessThan(30);
});

test('a label gets a plate when cars take the whole zone', () => {
  expect(placeLabel(zone, 'Гості', [car(0, 0, 200, 100)])).toMatchObject({ x: 100, y: 50, covered: true });
});

test('a free corner outside a triangle is not used', () => {
  const triangle = [
    { x: 0, y: 0 },
    { x: 200, y: 0 },
    { x: 0, y: 200 },
  ];
  const placed = placeLabel(triangle, 'Гості', [car(0, 0, 200, 130)]);
  expect(placed).toMatchObject({ covered: true });
});

test('a label wider than its shape is hidden', () => {
  expect(placeLabel(rectangle({ x: 0, y: 0 }, 40, 40), 'Довга назва зони', [])).toBeUndefined();
});
