/** What the parking screen remembers on this device to make the next offer. */
import type { Placement } from '@spgs/yard';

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

/** A damaged value counts as none. The server still checks whatever is offered from it. */
export function lastPlace(memory: Memory, scope: string, carId: string): Placement | null {
  try {
    const { x, y, headingDeg } = JSON.parse(memory.read(`${scope}:${carId}`) ?? 'null');
    if (![x, y, headingDeg].every(Number.isFinite)) return null;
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

export const lastYard = (memory: Memory, accountId: string): string | null => memory.read(yardKey(accountId));

export const rememberYard = (memory: Memory, accountId: string, yardId: string): void =>
  memory.write(yardKey(accountId), yardId);
