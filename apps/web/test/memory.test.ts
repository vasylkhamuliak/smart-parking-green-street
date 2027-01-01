import { describe, expect, it, vi } from 'vitest';
import { lastPlace, lastYard, rememberParking, rememberYard, type Memory } from '../src/parking/memory';

const account = crypto.randomUUID();
const yard = crypto.randomUUID();
const scope = `parking:${account}:${yard}`;
const carId = crypto.randomUUID();
const memory = (entries: Record<string, string> = {}): Memory => {
  const map = new Map(Object.entries(entries));
  return { read: (key) => map.get(key) ?? null, write: (key, value) => void map.set(key, value) };
};
const placeFrom = (value: string) => lastPlace(memory({ [`${scope}:${carId}`]: value }), scope, carId);
const yardFrom = (value: string) => lastYard(memory({ [`parking:${account}:yard`]: value }), account);

describe('the remembered place', () => {
  it('comes back as it was stored, for this car and yard only', () => {
    const store = memory();
    const place = { center: { x: 4.25, y: -3 }, headingDeg: -90 };
    rememberParking(store, scope, carId, place);
    expect(lastPlace(store, scope, carId)).toEqual(place);
    expect(lastPlace(store, scope, crypto.randomUUID())).toBeNull();
    expect(lastPlace(store, `parking:${account}:${crypto.randomUUID()}`, carId)).toBeNull();
  });

  it.each([
    ['damaged', '{"x":1,'],
    ['empty', ''],
    ['null', 'null'],
    ['a list', '[1,2,3]'],
    ['text instead of numbers', '{"x":"1","y":"2","headingDeg":"0"}'],
    ['without a heading', '{"x":1,"y":2}'],
    ['infinite', '{"x":1e999,"y":2,"headingDeg":0}'],
    ['deeply nested', '['.repeat(100_000)],
    // So far away that a car has no area in floating point, and would seem to fit every plan.
    ['huge', '{"x":1e17,"y":1e17,"headingDeg":0}'],
    ['a turn the server refuses', '{"x":1,"y":2,"headingDeg":725}'],
  ])('is ignored when it is %s', (_, value) => {
    expect(placeFrom(value)).toBeNull();
  });
});

describe('the yard visited last', () => {
  it('comes back for the same account only', () => {
    const store = memory();
    rememberYard(store, account, yard);
    expect(lastYard(store, account)).toBe(yard);
    expect(lastYard(store, crypto.randomUUID())).toBeNull();
  });

  // "." and ".." survive encodeURIComponent and change the address of the request.
  it.each(['.', '..', '', '../auth/account', '?recent=1', '//other.test', yard + '/edit', 'a'.repeat(5_000_000)])(
    'is ignored when it is not a yard id (case %#)',
    (value) => {
      expect(yardFrom(value)).toBeNull();
    },
  );

  it('makes no request for a foreign value', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json({ items: [{ id: yard }] }));
    vi.stubGlobal('fetch', fetch);
    vi.stubGlobal('localStorage', { getItem: () => '.' });
    const { openingYard } = await import('../src/editor/opening-yard');
    expect(await openingYard(account)).toBe(yard);
    expect(fetch.mock.calls.map(([url]) => url)).toEqual(['/api/yards?recent=1']);
    vi.unstubAllGlobals();
  });
});
