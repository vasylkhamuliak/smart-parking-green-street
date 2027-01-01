import { expect, it } from 'vitest';
import { tapTarget } from '../src/parking/tap3d';

const size = { length: 4.5, width: 1.8 };
const mark = { id: 'mark', center: { x: 2, y: 3 }, headingDeg: 0, ...size };
const space = { index: 7, center: { x: 10, y: 3 }, headingDeg: 0, length: 5, width: 2.5 };
const over = (x: number, y: number) => () => ({ x, y });

it('chooses a car before a space, and a space before the ground', () => {
  expect(tapTarget(over(2, 3), [mark], [{ ...space, center: mark.center }])).toEqual({ mark: 'mark' });
  expect(tapTarget(over(10, 3), [mark], [space])).toEqual({ space: 7 });
  expect(tapTarget(over(20.123, 3), [mark], [space])).toEqual({ point: { x: 20.12, y: 3 } });
});

it('hits a car by its roof when the ground behind it is another space', () => {
  const pointAt = (height: number) => (height > 1 ? { x: 2, y: 3 } : { x: 10, y: 3 });
  expect(tapTarget(pointAt, [mark], [space])).toEqual({ mark: 'mark' });
});

it('chooses nothing in the sky', () => {
  expect(tapTarget(() => null, [mark], [space])).toBeNull();
});
