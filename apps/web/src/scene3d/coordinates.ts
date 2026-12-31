import type { Point } from '@spgs/yard';

export function world({ x, y }: Point, height = 0): [number, number, number] {
  return [x, height, y];
}

// The nose points down local -Z. Positive Three.js yaw turns it to the left.
export function yaw(headingDeg: number) {
  return (-(headingDeg % 360) * Math.PI) / 180;
}
