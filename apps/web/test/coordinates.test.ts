import { expect, it } from 'vitest';
import { Vector3 } from 'three';
import { world, yaw } from '../src/scene3d/coordinates';

it('keeps east right, south down and elevation independent', () => {
  expect(world({ x: -3, y: 7 }, 4)).toEqual([-3, 4, 7]);
  expect(world({ x: 5, y: -2 })).toEqual([5, 0, -2]);
});
it.each([
  [0, 0, -1],
  [90, 1, 0],
  [180, 0, 1],
  [270, -1, 0],
  [-90, -1, 0],
  [405, Math.SQRT1_2, -Math.SQRT1_2],
] as const)('faces clockwise at %d degrees', (heading, x, z) => {
  const nose = new Vector3(0, 0, -1).applyAxisAngle(new Vector3(0, 1, 0), yaw(heading));
  expect(nose.x).toBeCloseTo(x);
  expect(nose.z).toBeCloseTo(z);
});
