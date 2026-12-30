import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CAR_SIZES,
  createYard,
  parkingSpaces,
  parseYardDocument,
  spaceUnder,
  vehicleFootprint,
  type ParkingSpace,
  type Yard,
} from '../src/index.ts';

const rect = (x: number, y: number, width: number, depth: number) => [
  { x, y },
  { x: x + width, y },
  { x: x + width, y: y + depth },
  { x, y: y + depth },
];
const space = (id: string, x: number, y = 5): ParkingSpace => ({
  id,
  kind: 'standard',
  center: { x, y },
  headingDeg: 0,
  length: 5,
  width: 2.5,
});
const yard = (changes: Partial<Yard>): Yard => ({
  ...createYard('yard', 'Вигаданий двір', rect(0, 0, 30, 20)),
  ...changes,
});
const car = (x: number, y = 5, headingDeg = 0) => vehicleFootprint(CAR_SIZES.medium, { center: { x, y }, headingDeg });

test('a plan keeps its spaces, and a plan without them stays valid', () => {
  const plan = yard({ parkingSpaces: [space('a', 3), { ...space('b', 5.5), kind: 'electric', label: 'Е1' }] });
  const result = parseYardDocument({ yard: plan });
  assert.ok(result.ok);
  assert.deepEqual(result.document.yard.parkingSpaces, plan.parkingSpaces);
  assert.deepEqual(result.warnings, [], 'neighbours with a common side do not overlap');
  const bare = parseYardDocument({ yard: yard({}) });
  assert.ok(bare.ok);
  assert.equal('parkingSpaces' in bare.document.yard, false);
});

test('a wrong space is refused', () => {
  for (const [changes, code] of [
    [{ kind: 'reserved' }, 'invalid_type'],
    [{ width: 0 }, 'invalid_size'],
    [{ headingDeg: '0' }, 'invalid_type'],
    [{ owner: 'x' }, 'unknown_field'],
    [{ id: 'yard' }, 'duplicate_id'],
  ] as const) {
    const result = parseYardDocument({ yard: yard({ parkingSpaces: [{ ...space('a', 3), ...changes } as never] }) });
    assert.ok(!result.ok, JSON.stringify(changes));
    assert.equal(result.errors[0]!.code, code);
  }
});

test('a space outside, on a building or over another is saved with a warning and not offered', () => {
  const plan = yard({
    obstacles: [{ id: 'house', kind: 'building', polygon: rect(10, 3, 4, 4) }],
    parkingSpaces: [space('ok', 3), space('house-side', 11), space('out', 30), space('over', 3.5)],
  });
  const result = parseYardDocument({ yard: plan });
  assert.ok(result.ok);
  assert.deepEqual(
    result.warnings.map((warning) => warning.code),
    ['space_overlaps_obstacle', 'space_outside_boundary', 'spaces_overlap'],
  );
  assert.deepEqual(
    parkingSpaces(plan).map((item) => item.id),
    ['ok', 'over'],
  );
});

test('a plan without spaces offers virtual ones', () => {
  const spaces = parkingSpaces(yard({ parkingZones: [{ id: 'z', kind: 'allowed', polygon: rect(2, 2, 10, 5) }] }));
  assert.equal(spaces.length, 4);
  assert.equal(spaces[0]!.id, undefined);
});

test('a car belongs to the space that holds most of it', () => {
  const plan = yard({ parkingSpaces: [space('a', 3), space('b', 5.5)] });
  assert.equal(spaceUnder(plan, car(3)), 'a');
  assert.equal(spaceUnder(plan, car(5.2)), 'b');
  assert.equal(spaceUnder(plan, car(15)), null);
  assert.equal(spaceUnder(plan, car(3, 8.5)), null, 'mostly in the driveway');
  assert.equal(spaceUnder(plan, car(4.25, 5, 90)), null, 'across two spaces');
});
