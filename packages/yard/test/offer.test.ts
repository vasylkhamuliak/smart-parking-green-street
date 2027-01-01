import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CAR_SIZES,
  createYard,
  offerPlace,
  parkingSpaces,
  zoneHeading,
  type StandingCar,
  type Yard,
} from '../src/index.ts';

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
/** Four spaces across a strip of 10 by 5 metres, at x 1.25, 3.75, 6.25 and 8.75. */
const strip = yard({ parkingZones: [{ id: 'z', kind: 'allowed', polygon: rect(0, 0, 10, 5) }] });
const spaces = parkingSpaces(strip);
const size = CAR_SIZES.medium;
const place = (x: number, y = 2.5, headingDeg = 180) => ({ center: { x, y }, headingDeg });
const standing = (x: number, fresh = true): StandingCar => ({ ...place(x), ...size, fresh });

test('without history nothing is suggested', () => {
  assert.equal(offerPlace(strip, spaces, size, [], null), null);
});

test('the last place comes first', () => {
  assert.deepEqual(offerPlace(strip, spaces, size, [standing(1.25)], place(6.25)), place(6.25));
});

test('a taken last place gives the free space nearest to it', () => {
  const offer = offerPlace(strip, spaces, size, [standing(6.25), standing(8.75)], place(6.25));
  assert.equal(offer?.center.x, 3.75);
});

test('ground under an old mark is not suggested', () => {
  const offer = offerPlace(strip, spaces, size, [standing(6.25, false), standing(3.75, false)], place(6.25));
  assert.equal(offer?.center.x, 8.75);
});

test('a last place that no longer fits the plan is not suggested', () => {
  const walled = yard({ ...strip, obstacles: [{ id: 'b', kind: 'building', polygon: rect(5, 0, 5, 5) }] });
  const offer = offerPlace(walled, parkingSpaces(walled), size, [], place(6.25));
  assert.equal(offer?.center.x, 3.75);
});

test('a full yard gives no suggestion', () => {
  const full = [1.25, 3.75, 6.25, 8.75].map((x) => standing(x));
  assert.equal(offerPlace(strip, spaces, size, full, place(6.25)), null);
});

test('a reserved space is not offered to replace the last place', () => {
  const marked: Yard = {
    ...strip,
    parkingSpaces: [
      { id: 'a', kind: 'accessible', ...place(3.75), length: 5, width: 2.5 },
      { id: 's', kind: 'standard', ...place(8.75), length: 5, width: 2.5 },
    ],
  };
  const offer = offerPlace(marked, parkingSpaces(marked), size, [standing(1.25)], place(1.25));
  assert.equal(offer?.center.x, 8.75);
});

test('a yard without spaces offers only the last position', () => {
  const plain = yard();
  assert.deepEqual(offerPlace(plain, [], size, [], place(12, 9, 33)), place(12, 9, 33));
  assert.equal(offerPlace(plain, [], size, [standing(12)], place(12, 2.5)), null);
});

test('a zone gives its heading to a car placed by hand', () => {
  assert.equal(zoneHeading(strip, { x: 4, y: 2 }), spaces[0]!.headingDeg);
  assert.equal(zoneHeading(strip, { x: 20, y: 10 }), null);
});
