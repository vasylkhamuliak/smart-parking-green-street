import { expect, it } from 'vitest';
import { rescale } from '../src/look/photo';

it('sets the scale by two points and keeps the first one where it was', () => {
  const placement = { x: 0, y: 0, metresPerPixel: 0.1, rotationDeg: 0 };
  expect(
    rescale(
      placement,
      [
        { x: 4, y: 4 },
        { x: 8, y: 4 },
      ],
      8,
    ),
  ).toEqual({ x: -4, y: -4, metresPerPixel: 0.2, rotationDeg: 0 });
});
