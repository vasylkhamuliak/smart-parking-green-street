import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createYard, parseYardDocument, rowSpaces, suggestSpaces, type RowOptions, type Yard } from '../src/index.ts';

const rect = (x: number, y: number, width: number, depth: number) => [
  { x, y },
  { x: x + width, y },
  { x: x + width, y: y + depth },
  { x, y: y + depth },
];
const yard = (changes: Partial<Yard> = {}): Yard => ({
  ...createYard('yard', 'Вигаданий двір', rect(0, 0, 30, 20)),
  ...changes,
});
const options: RowOptions = { angle: 90, width: 2.5, length: 5, kind: 'standard', flip: false };
const along = (plan: Yard, changes: Partial<RowOptions> = {}, from = 0, to = 10) =>
  rowSpaces(plan, { x: from, y: 0 }, { x: to, y: 0 }, { ...options, ...changes });
const saved = (plan: Yard, spaces: ReturnType<typeof along>) =>
  parseYardDocument({ yard: { ...plan, parkingSpaces: spaces.map((space, i) => ({ id: 's' + i, ...space })) } });

test('a line along a kerb fills with spaces on the side that has room', () => {
  for (const [angle, count] of [
    [90, 4],
    [0, 2],
    [45, 2],
  ] as const) {
    const row = along(yard(), { angle });
    assert.equal(row.length, count, String(angle));
    assert.ok(row.every((space) => space.center.y > 0));
    const result = saved(yard(), row);
    assert.ok(result.ok);
    assert.deepEqual(result.warnings, [], String(angle));
  }
  assert.equal(along(yard(), { angle: 45 }, 0, 30).length, 7);
});

test('the other side is offered on request and drawing direction does not matter', () => {
  assert.equal(along(yard(), { flip: true }).length, 0);
  assert.equal(rowSpaces(yard(), { x: 10, y: 0 }, { x: 0, y: 0 }, options).length, 4);
});

test('a row skips obstacles, forbidden zones and existing spaces', () => {
  const house = yard({ obstacles: [{ id: 'h', kind: 'building', polygon: rect(2.6, 1, 2, 2) }] });
  assert.equal(along(house).length, 3);
  const zone = yard({ parkingZones: [{ id: 'z', kind: 'forbidden', polygon: rect(0, 0, 5, 5) }] });
  assert.equal(along(zone).length, 2);
  const full = yard({ parkingSpaces: along(yard()).map((space, i) => ({ id: 's' + i, ...space })) });
  assert.equal(along(full).length, 0);
});

test('a line without length, or too short, gives no spaces', () => {
  assert.equal(along(yard(), {}, 3, 3).length, 0);
  assert.equal(along(yard(), {}, 0, 2).length, 0);
});

test('the allowed zones give spaces of the chosen size and kind, without the taken places', () => {
  const plan = yard({
    parkingZones: [
      { id: 'a', kind: 'allowed', polygon: rect(0, 0, 10, 5) },
      { id: 'f', kind: 'forbidden', polygon: rect(7.5, 0, 2.5, 5) },
    ],
  });
  const found = suggestSpaces(plan, { kind: 'electric', width: 2.5, length: 5 });
  assert.equal(found.length, 3);
  assert.ok(found.every((space) => space.kind === 'electric'));
  const result = saved(plan, found);
  assert.ok(result.ok);
  assert.deepEqual(result.warnings, []);
  assert.equal(suggestSpaces(plan, { kind: 'accessible', width: 3.5, length: 5 }).length, 2);
  const full = { ...plan, parkingSpaces: found.map((space, i) => ({ id: 's' + i, ...space })) };
  assert.equal(suggestSpaces(full, { kind: 'standard', width: 2.5, length: 5 }).length, 0);
});

test('zone fill excludes an obstacle just inside the bay but outside the car', () => {
  const plan = yard({
    parkingZones: [{ id: 'a', kind: 'allowed', polygon: rect(0, 0, 10, 5) }],
    obstacles: [{ id: 'post', kind: 'building', polygon: rect(0, 1, 0.2, 1) }],
  });
  const found = suggestSpaces(plan, options);
  const result = saved(plan, found);
  assert.ok(result.ok);
  assert.deepEqual(result.warnings, []);
  assert.equal(found.length, 3);
});
