/** What the parking screen remembers on this device to make the next offer. */
import { COORDINATE_LIMIT_M, type Placement } from '@spgs/yard';

export interface Memory {
  read: (key: string) => string | null;
  write: (key: string, value: string) => void;
}

/** A browser that blocks storage only loses the suggestion. */
export const browserMemory: Memory = {
  read: (key) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  write: (key, value) => {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Parking also works without it.
    }
  },
};

export const lastCar = (memory: Memory, scope: string): string | null => memory.read(scope);

/**
 * A damaged value, or one the server would refuse in any yard, counts as none. Very far away a car has no area in
 * floating point and would seem to fit. The server still checks whatever is offered from it.
 */
export function lastPlace(memory: Memory, scope: string, carId: string): Placement | null {
  try {
    const { x, y, headingDeg } = JSON.parse(memory.read(`${scope}:${carId}`) ?? 'null');
    if (![x, y, headingDeg].every(Number.isFinite)) return null;
    if (Math.max(Math.abs(x), Math.abs(y)) > COORDINATE_LIMIT_M || Math.abs(headingDeg) > 360) return null;
    return { center: { x, y }, headingDeg };
  } catch {
    return null;
  }
}

export function rememberParking(memory: Memory, scope: string, carId: string, { center, headingDeg }: Placement): void {
  memory.write(scope, carId);
  memory.write(`${scope}:${carId}`, JSON.stringify({ x: center.x, y: center.y, headingDeg }));
}

const yardKey = (accountId: string) => `parking:${accountId}:yard`;

/** Anything but a yard id counts as none: "." or ".." would change the address it is put into. */
export function lastYard(memory: Memory, accountId: string): string | null {
  const value = memory.read(yardKey(accountId));
  return value && /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value) ? value : null;
}

export const rememberYard = (memory: Memory, accountId: string, yardId: string): void =>
  memory.write(yardKey(accountId), yardId);
