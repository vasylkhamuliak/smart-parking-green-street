import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  boundsOf,
  createYard,
  insertVertex,
  moveObject,
  moveVertex,
  nextId,
  openingWidth,
  parseYardDocument,
  placeOpening,
  polygonArea,
  rectangle,
  removeObject,
  removeVertex,
  resizePoints,
  setSideLength,
  sideLengths,
  snapPoint,
} from '../src/index.ts';
import type { Entrance, Point, Yard } from '../src/index.ts';

const points = (...pairs: [number, number][]): Point[] => pairs.map(([x, y]) => ({ x, y }));
const opening = (start: Point, end: Point): Entrance => ({ id: 'gate-1', kind: 'both', start, end });

function yardWith(vertices: Point[], ...entrances: Entrance[]): Yard {
  return { ...createYard('yard-1', 'Test yard', vertices), entrances };
}

const square = points([0, 0], [10, 0], [10, 10], [0, 10]);
const gate = (yard: Yard): Entrance => yard.entrances[0]!;

function assertValid(yard: Yard): void {
  const result = parseYardDocument({ yard });
  assert.deepEqual(result.ok ? [] : result.errors, []);
}

test('bounds, rectangle, resize and snapping', () => {
  assert.deepEqual(boundsOf(points([2, 3], [-1, 7], [4, 5])), {
    minX: -1,
    minY: 3,
    maxX: 4,
    maxY: 7,
    width: 5,
    depth: 4,
  });
  assert.deepEqual(rectangle({ x: 5, y: 5 }, 4, 2), points([3, 4], [7, 4], [7, 6], [3, 6]));
  assert.deepEqual(resizePoints(points([1, 1], [3, 1], [3, 2]), 4, 3), points([1, 1], [5, 1], [5, 4]));
  assert.deepEqual(snapPoint({ x: 0.29, y: -1.26 }, 0.1), { x: 0.3, y: -1.3 });
  assert.deepEqual(snapPoint({ x: 0.29, y: 1 }, 0), { x: 0.29, y: 1 });
});

test('setting a side length keeps a rectangle or moves one vertex', () => {
  const yard = yardWith(square);
  assert.deepEqual(setSideLength(yard, 0, 14).boundary.vertices, points([0, 0], [14, 0], [14, 10], [0, 10]));
  assert.deepEqual(setSideLength(yard, 0, 14, 'vertex').boundary.vertices, points([0, 0], [14, 0], [10, 10], [0, 10]));
  assert.deepEqual(setSideLength(yard, 3, 12).boundary.vertices, points([0, -2], [10, -2], [10, 10], [0, 10]));
  for (let side = 0; side < 4; side++) {
    assert.ok(Math.abs(sideLengths(setSideLength(yard, side, 7.35).boundary.vertices)[side]! - 7.35) < 1e-9);
  }
  assert.throws(() => setSideLength(yard, 0, 0), RangeError);
  assert.throws(() => setSideLength(yard, 9, 5), RangeError);
});

test('a new vertex does not change the shape, a triangle keeps its vertices', () => {
  const yard = insertVertex(yardWith(square), 3, { x: 1, y: 4 });
  assert.deepEqual(yard.boundary.vertices, points([0, 0], [10, 0], [10, 10], [0, 10], [0, 4]));
  assert.equal(polygonArea(yard.boundary.vertices), 100);
  assert.deepEqual(removeVertex(yard, 4)!.boundary.vertices, square);
  assert.equal(removeVertex(yardWith(square.slice(0, 3)), 0), undefined);
});

test('an entrance follows its side and keeps its width', () => {
  const yard = yardWith(square, opening({ x: 10, y: 2 }, { x: 10, y: 6 }));
  const slanted = moveVertex(yard, 2, { x: 14, y: 11 });
  assertValid(slanted);
  assert.ok(Math.abs(openingWidth(gate(slanted)) - 4) < 1e-9);
  // The start corner stayed, so the distance from it is kept.
  assert.ok(Math.abs(Math.hypot(gate(slanted).start.x - 10, gate(slanted).start.y) - 2) < 1e-9);

  const fromEnd = moveVertex(yard, 1, { x: 10, y: -5 });
  assert.deepEqual([gate(fromEnd).start, gate(fromEnd).end], points([10, 2], [10, 6]));

  const shifted = setSideLength(yard, 0, 20);
  assert.deepEqual([gate(shifted).start, gate(shifted).end], points([20, 2], [20, 6]));

  const short = setSideLength(yard, 1, 3);
  assertValid(short);
  assert.equal(openingWidth(gate(short)), 3);
});

test('an entrance on an untouched side is not recalculated', () => {
  const yard = yardWith(square, opening({ x: 10, y: 2 }, { x: 10, y: 6 }));
  assert.equal(gate(moveVertex(yard, 0, { x: -3, y: -1 })), gate(yard));
});

test('an entrance survives inserted, moved and removed vertices', () => {
  const yard = yardWith(square, opening({ x: 10, y: 2 }, { x: 10, y: 6 }));
  const split = insertVertex(yard, 1, { x: 10, y: 5 });
  assertValid(split);
  assert.equal(gate(split), gate(yard));
  const bent = moveVertex(split, 2, { x: 13, y: 5 });
  assertValid(bent);
  assertValid(removeVertex(bent, 2)!);
  for (const index of [0, 1, 2, 3]) assertValid(removeVertex(yard, index)!);
});

test('random edits keep entrances on the boundary', () => {
  let seed = 7;
  const random = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let run = 0; run < 300; run++) {
    let yard = yardWith(square, opening({ x: 3, y: 0 }, { x: 6, y: 0 }), {
      ...opening({ x: 0, y: 9 }, { x: 0, y: 7 }),
      id: 'gate-2',
    });
    for (let step = 0; step < 8; step++) {
      const count = yard.boundary.vertices.length;
      const index = Math.floor(random() * count);
      const near = yard.boundary.vertices[index]!;
      const pick = random();
      if (pick < 0.5) yard = moveVertex(yard, index, { x: near.x + random() * 4 - 2, y: near.y + random() * 4 - 2 });
      else if (pick < 0.7) {
        const next = yard.boundary.vertices[(index + 1) % count]!;
        const t = 0.2 + random() * 0.6;
        yard = insertVertex(yard, index, { x: near.x + (next.x - near.x) * t, y: near.y + (next.y - near.y) * t });
      } else if (pick < 0.8) yard = removeVertex(yard, index) ?? yard;
      else yard = setSideLength(yard, index, 1 + random() * 12, random() < 0.5 ? 'side' : 'vertex');
      const result = parseYardDocument({ yard });
      const off = result.ok ? [] : result.errors.filter((e) => e.code === 'entrance_off_boundary');
      assert.deepEqual(off, [], JSON.stringify(yard));
    }
  }
});

test('objects move, entrances slide along the boundary', () => {
  const yard: Yard = {
    ...yardWith(square, opening({ x: 10, y: 2 }, { x: 10, y: 6 })),
    barriers: [{ id: 'fence-1', kind: 'fence', path: points([1, 1], [4, 1]) }],
    obstacles: [{ id: 'tree-1', kind: 'tree', polygon: rectangle({ x: 5, y: 5 }, 1, 1) }],
    parkingZones: [{ id: 'zone-1', kind: 'forbidden', polygon: rectangle({ x: 2, y: 8 }, 2, 2) }],
  };
  assert.deepEqual(moveObject(yard, 'barriers', 'fence-1', 1, 2).barriers[0]!.path, points([2, 3], [5, 3]));
  assert.deepEqual(boundsOf(moveObject(yard, 'obstacles', 'tree-1', 1, -1).obstacles[0]!.polygon).minX, 5.5);
  assert.deepEqual(boundsOf(moveObject(yard, 'parkingZones', 'zone-1', 1, 0).parkingZones[0]!.polygon).maxX, 4);
  const slid = gate(moveObject(yard, 'entrances', 'gate-1', -4, 20));
  assert.deepEqual([slid.start, slid.end], points([8, 10], [4, 10]));
  assertValid(moveObject(yard, 'entrances', 'gate-1', -9, -4));
  assert.deepEqual(removeObject(yard, 'barriers', 'fence-1').barriers, []);
  assert.equal(nextId(yard, 'tree'), 'tree-2');
  assert.equal(nextId(yard, 'pole'), 'pole-1');
});

test('an opening is placed on the closest side and fits it', () => {
  assert.deepEqual(placeOpening(square, { x: 9.5, y: 0.2 }, 4), { start: { x: 6, y: 0 }, end: { x: 10, y: 0 } });
  assert.deepEqual(placeOpening(square, { x: 5, y: 9 }, 40), { start: { x: 10, y: 10 }, end: { x: 0, y: 10 } });
});

test('an entrance may span a straight vertex', () => {
  const straight = points([0, 0], [10, 0], [20, 0], [20, 10], [0, 10]);
  const yard = yardWith(straight, opening({ x: 6, y: 0 }, { x: 14, y: 0 }));
  assert.equal(moveObject(yard, 'entrances', 'gate-1', 0, 0), yard);
  const slid = gate(moveObject(yard, 'entrances', 'gate-1', 1, 0.3));
  assert.deepEqual([slid.start, slid.end], points([7, 0], [15, 0]));
  const along = gate(moveVertex(yard, 1, { x: 11, y: 0 }));
  assert.equal(openingWidth(along), 8);
  assertValid(moveVertex(yard, 1, { x: 11, y: 3 }));
  // At a real corner the opening stops.
  const corner = gate(moveObject(yard, 'entrances', 'gate-1', 50, -5));
  assert.deepEqual([corner.start, corner.end], points([12, 0], [20, 0]));
});

test('several straight vertices do not narrow or detach an entrance', () => {
  let yard = yardWith(square, opening({ x: 1, y: 0 }, { x: 9, y: 0 }));
  for (const x of [7, 5, 4, 3, 2]) yard = insertVertex(yard, 0, { x, y: 0 });
  assertValid(yard);
  assert.equal(openingWidth(gate(moveObject(yard, 'entrances', 'gate-1', 0.5, 0))), 8);
  assert.equal(gate(moveVertex(yard, 3, { x: 4.1, y: 0 })), gate(yard));
  assert.equal(gate(removeVertex(yard, 3)!), gate(yard));
  // The bend at x=3 leaves the straight part from 4 to 10.
  const bent = moveVertex(yard, 2, { x: 3, y: 1 });
  assertValid(bent);
  assert.deepEqual([gate(bent).start, gate(bent).end], points([4, 0], [10, 0]));
  // The straight run may pass through vertex 0.
  const rotated = {
    ...yard,
    boundary: { vertices: [...yard.boundary.vertices.slice(3), ...yard.boundary.vertices.slice(0, 3)] },
  };
  assert.equal(openingWidth(gate(moveObject(rotated, 'entrances', 'gate-1', -0.5, 0))), 8);
});

test('bends on slanted straight runs keep entrances valid and as wide as possible', () => {
  let seed = 11;
  const random = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let run = 0; run < 1000; run++) {
    const angle = random() * Math.PI * 2;
    const turn = ({ x, y }: Point): Point => ({
      x: 500 + x * Math.cos(angle) - y * Math.sin(angle),
      y: -90 + x * Math.sin(angle) + y * Math.cos(angle),
    });
    let yard = yardWith(square.map(turn), opening(turn({ x: 1, y: 0 }), turn({ x: 9, y: 0 })));
    const cuts = Array.from({ length: 4 }, () => 0.5 + random() * 9).sort((a, b) => b - a);
    for (const x of cuts) yard = insertVertex(yard, 0, turn({ x, y: 0 }));
    const slid = moveObject(yard, 'entrances', 'gate-1', random() - 0.5, random() - 0.5);
    assert.ok(Math.abs(openingWidth(gate(slid)) - 8) < 1e-6);
    const index = 1 + Math.floor(random() * 4);
    const stops = [0, ...cuts.toReversed(), 10];
    const bent = moveVertex(yard, index, turn({ x: stops[index]!, y: 1 }));
    const result = parseYardDocument({ yard: bent });
    if (!result.ok) assert.ok(!result.errors.some((e) => e.code === 'entrance_off_boundary'), JSON.stringify(bent));
    const room = Math.max(stops[index - 1]!, 10 - stops[index + 1]!);
    assert.ok(openingWidth(gate(bent)) >= Math.min(8, room) - 1e-6);
  }
});

test('a vertex is not added at a corner, a side length must be finite', () => {
  const yard = yardWith(square);
  assert.equal(insertVertex(yard, 0, { x: -1, y: 0 }), yard);
  assert.equal(insertVertex(yard, 0, { x: 10, y: 0 }), yard);
  assert.throws(() => setSideLength(yard, 0, Infinity), RangeError);
});
