import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { importDraft, parseYardDocument, summarize } from '../src/index.ts';
import type { ParseResult } from '../src/index.ts';

const fixtures = join(import.meta.dirname, '../fixtures');
const load = (kind: string, name: string): any => JSON.parse(readFileSync(join(fixtures, kind, name), 'utf8'));
const errorsOf = (result: ParseResult) => (result.ok ? [] : result.errors);
const codes = (result: ParseResult): string[] =>
  [...new Set([...errorsOf(result), ...result.warnings].map((issue) => issue.code))].sort();

test('valid fixtures have no errors and no warnings', () => {
  for (const name of readdirSync(join(fixtures, 'valid'))) {
    const result = parseYardDocument(load('valid', name));
    assert.deepEqual(codes(result), [], name);
    assert.ok(result.ok);
    assert.deepEqual(result.document, load('valid', name), name);
  }
});

test('each invalid fixture yields exactly the code in its name', () => {
  for (const name of readdirSync(join(fixtures, 'invalid'))) {
    const result = parseYardDocument(load('invalid', name));
    assert.equal(result.ok, false, name);
    assert.deepEqual(codes(result), [name.replace('.json', '')], name);
  }
});

test('wrong roots are reported', () => {
  for (const root of [null, [], 'yard', 7, true, undefined]) {
    assert.deepEqual(codes(parseYardDocument(root)), ['invalid_type']);
    assert.deepEqual(codes(importDraft(root)), ['invalid_type']);
  }
  assert.deepEqual(codes(parseYardDocument({})), ['missing_field']);
});

test('reports several issues with exact paths', () => {
  const input = load('valid', 'obstacles.json');
  input.yard.obstacles[0].polygon[2].x = Number.NaN;
  input.yard.extra = 1;
  input.snapshot.positions.push(input.snapshot.positions[0]);
  const found = errorsOf(parseYardDocument(input)).map((issue) => `${issue.code} ${issue.path}`);
  assert.deepEqual(found.sort(), [
    'duplicate_position snapshot.positions[4].vehicleId',
    'invalid_number yard.obstacles[0].polygon[2].x',
    'unknown_field yard.extra',
  ]);
});

test('placement problems are warnings, touching is not a problem', () => {
  const input = load('valid', 'rectangle.json');
  input.yard.obstacles = [
    {
      id: 'block',
      kind: 'other',
      polygon: [
        { x: 22, y: 1 },
        { x: 26, y: 1 },
        { x: 26, y: 3 },
        { x: 22, y: 3 },
      ],
    },
  ];
  input.yard.barriers = [
    {
      id: 'wall',
      kind: 'fence',
      path: [
        { x: 7, y: 8 },
        { x: 9, y: 8 },
        { x: 30, y: 8 },
      ],
    },
  ];
  input.snapshot.positions[2] = { vehicleId: 'van-01', center: { x: 23, y: 2 }, headingDeg: 90 };
  input.snapshot.positions[1].center = { x: 9, y: 8 };
  const result = parseYardDocument(input);
  assert.ok(result.ok);
  assert.deepEqual(codes(result), [
    'barrier_outside_boundary',
    'obstacle_outside_boundary',
    'vehicle_crosses_barrier',
    'vehicle_outside_boundary',
    'vehicle_overlaps_obstacle',
    'vehicles_overlap',
  ]);

  const touching = load('valid', 'rectangle.json');
  touching.snapshot.positions[0].center = { x: 0.9, y: 2.25 };
  touching.snapshot.positions[1].center = { x: 2.7, y: 2.25 };
  touching.yard.barriers = [
    {
      id: 'wall',
      kind: 'fence',
      path: [
        { x: 3.6, y: 0 },
        { x: 3.6, y: 5 },
      ],
    },
  ];
  assert.deepEqual(codes(parseYardDocument(touching)), []);
});

test('summary reports sizes and counts', () => {
  const result = parseYardDocument(load('valid', 'rectangle.json'));
  assert.ok(result.ok);
  const summary = summarize(result.document);
  assert.equal(summary.area, 384);
  assert.equal(summary.perimeter, 80);
  assert.deepEqual(summary.sideLengths, [24, 16, 24, 16]);
  assert.equal(summary.counts.parkingZones, 1);
  assert.equal(summary.positions, 3);
});

test('mutated documents never throw', () => {
  const source = JSON.stringify(load('valid', 'obstacles.json'));
  const paths: string[][] = [];
  const walk = (value: unknown, path: string[]): void => {
    paths.push(path);
    if (typeof value !== 'object' || value === null) return;
    for (const [key, child] of Object.entries(value)) walk(child, [...path, key]);
  };
  walk(JSON.parse(source), []);
  const replacements = [null, true, '', 'x', -1, 0, 1e308, Number.NaN, Infinity, [], {}, [null], undefined];
  for (const path of paths.slice(1)) {
    for (const replacement of replacements) {
      const mutated = JSON.parse(source);
      const parent = path.slice(0, -1).reduce((node, key) => node[key], mutated);
      parent[path.at(-1)!] = replacement;
      assert.doesNotThrow(() => parseYardDocument(mutated), `${path.join('.')} = ${String(replacement)}`);
    }
  }
});

const draft = () => ({
  w: 12,
  h: 9,
  units: 'm',
  origin: 'top-left',
  angle: 'clockwise degrees from up',
  position: 'center',
  border: [
    { x: 0, y: 0 },
    { x: 12, y: 0 },
    { x: 12, y: 9 },
    { x: 0, y: 9 },
  ],
  entry: [2, 3],
  barrier: [
    { x: 6, y: 0 },
    { x: 6, y: 2 },
  ],
  cars: [{ x: 3, y: 4, k: 1, a: 90, l: 4, w: 2 }],
});

test('draft import', () => {
  const result = importDraft(draft());
  assert.ok(result.ok);
  assert.deepEqual(codes(result), []);
  assert.equal(result.document.yard.entrances[0]!.kind, 'both');
  assert.deepEqual(result.document.snapshot!.positions[0]!.center, { x: 3, y: 4 });

  assert.deepEqual(codes(importDraft({ ...draft(), w: 20 })), ['draft_size_mismatch']);
  assert.deepEqual(codes(importDraft({ ...draft(), units: 'ft' })), ['unsupported_convention']);
  assert.deepEqual(codes(importDraft({ ...draft(), entry: [2, 99] })), ['invalid_type']);
  assert.deepEqual(codes(importDraft({ ...draft(), entry: [0, 2] })), ['entrance_off_boundary']);
  for (const key of Object.keys(draft())) {
    for (const bad of [null, 'x', 5, [], [null], {}, undefined]) {
      assert.doesNotThrow(() => importDraft({ ...draft(), [key]: bad }));
    }
  }
});

const directory = mkdtempSync(join(tmpdir(), 'yard-'));
after(() => rmSync(directory, { recursive: true }));

test('CLI exit codes and messages', () => {
  const cli = join(import.meta.dirname, '../src/cli.ts');
  const run = (...args: string[]) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });
  const write = (name: string, text: string): string => {
    const file = join(directory, name);
    writeFileSync(file, text);
    return file;
  };
  const broken = write('broken.json', '{');
  const warning = write('warning.json', JSON.stringify({ ...draft(), h: 30 }));
  const missing = join(directory, 'missing.json');

  assert.equal(run(join(fixtures, 'valid')).status, 0);
  assert.equal(run(join(fixtures, 'invalid')).status, 1);
  assert.equal(run('--draft', warning).status, 0);
  assert.equal(run().status, 2);
  assert.equal(run('--unknown', warning).status, 2);
  assert.equal(run(missing).status, 1);
  assert.equal(run('--optional', missing).status, 0);
  assert.equal(run('--optional', broken).status, 1);
  const output = run(broken);
  assert.match(output.stderr, /invalid JSON/);
  assert.doesNotMatch(output.stderr, /\n\s+at /);
  assert.equal(run(directory + '/broken.json/x').status, 1);
});

test('only the CLI imports node modules', () => {
  const source = join(import.meta.dirname, '../src');
  for (const name of readdirSync(source).filter((file) => file !== 'cli.ts')) {
    assert.doesNotMatch(readFileSync(join(source, name), 'utf8'), /from 'node:/, name);
  }
});

const plain = (
  vertices: [number, number][] = [
    [0, 0],
    [10, 0],
    [10, 10],
    [0, 10],
  ],
): any => ({
  yard: {
    schemaVersion: 1,
    id: 'yard',
    name: 'Invented',
    boundary: { vertices: vertices.map(([x, y]) => ({ x, y })) },
    entrances: [],
    barriers: [],
    obstacles: [],
    parkingZones: [],
  },
});
const found = (result: ParseResult): string[] =>
  [...errorsOf(result), ...result.warnings].map((issue) => `${issue.code} ${issue.path}`);

test('a notch is detected for entrances, zones and barriers', () => {
  const input = plain([
    [0, 0],
    [1, 4],
    [2, 0.0000015],
    [10, 0],
    [10, 10],
    [0, 10],
  ]);
  const ends = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
  ];
  input.yard.entrances = [{ id: 'gate', kind: 'both', start: ends[0], end: ends[1] }];
  input.yard.barriers = [{ id: 'wall', kind: 'fence', path: ends }];
  input.yard.parkingZones = [{ id: 'zone', kind: 'allowed', polygon: [...ends, { x: 5, y: 5 }] }];
  assert.deepEqual(codes(parseYardDocument(input)), [
    'barrier_outside_boundary',
    'entrance_off_boundary',
    'zone_outside_boundary',
  ]);
});

test('extreme magnitudes are rejected', () => {
  for (const vertices of [
    [
      [0, 0],
      [1e200, 1e200],
      [2e200, 2e200],
    ],
    [
      [0, 0],
      [1e200, 0],
      [1e200, 1e200],
      [0, 1e200],
    ],
  ] as [number, number][][]) {
    assert.deepEqual(codes(parseYardDocument(plain(vertices))), ['invalid_number']);
  }
  const parked = (width: number, x: number): ParseResult =>
    parseYardDocument({
      ...plain(),
      snapshot: {
        schemaVersion: 1,
        yardId: 'yard',
        vehicles: [{ id: 'car', length: 4, width }],
        positions: [{ vehicleId: 'car', center: { x, y: 5 }, headingDeg: 0 }],
      },
    });
  assert.deepEqual(codes(parked(1e-16, 5)), ['invalid_size']);
  assert.deepEqual(codes(parked(0.009, 5)), ['invalid_size']);
  assert.deepEqual(codes(parked(2e6, 5)), ['invalid_size']);
  assert.deepEqual(codes(parked(0.01, 5)), []);
  assert.deepEqual(codes(parked(2, 1e20)), ['invalid_number']);
  assert.deepEqual(codes(parked(2, -1e6)), ['vehicle_outside_boundary']);
});

test('only own properties are read, once each', () => {
  assert.deepEqual(found(parseYardDocument(Object.create(plain()))), ['missing_field yard']);
  let reads = 0;
  const input = plain();
  const { yard } = input;
  Object.defineProperty(input, 'yard', { enumerable: true, get: () => (reads++, yard) });
  assert.ok(parseYardDocument(input).ok);
  assert.equal(reads, 1);
});

test('unusual unknown keys have unambiguous paths', () => {
  const input = { ...plain(), 'yard.id': 1 };
  input.yard['a"b'] = 1;
  assert.deepEqual(found(parseYardDocument(input)).sort(), [
    'unknown_field ["yard.id"]',
    'unknown_field yard["a\\"b"]',
  ]);
});

test('long issue lists are cut, and the document stays invalid', () => {
  const input = load('valid', 'rectangle.json');
  const ids = Array.from({ length: 100 }, (_, i) => `car-${i}`);
  input.snapshot.vehicles = ids.map((id) => ({ id, length: 4, width: 2 }));
  input.snapshot.positions = ids.map((vehicleId) => ({ vehicleId, center: { x: 8, y: 8 }, headingDeg: 0 }));
  const crowded = parseYardDocument(input);
  assert.ok(crowded.ok);
  assert.equal(crowded.warnings.length, 100);
  // The limit covers all kinds together, not each kind separately.
  input.yard.obstacles = ids.slice(0, 90).map((id) => ({
    id: `far-${id}`,
    kind: 'other',
    polygon: [
      { x: 900, y: 900 },
      { x: 901, y: 900 },
      { x: 901, y: 901 },
    ],
  }));
  const mixed = parseYardDocument(input);
  assert.equal(mixed.warnings.length, 100);
  assert.equal(mixed.warnings.filter((issue) => issue.code === 'obstacle_outside_boundary').length, 90);
  for (let i = 0; i < 1500; i++) input[`extra${i}`] = 1;
  input.yard.boundary.vertices = [
    { x: 0, y: 0 },
    { x: 9, y: 9 },
    { x: 9, y: 0 },
    { x: 0, y: 5 },
  ];
  const broken = parseYardDocument(input);
  assert.ok(!broken.ok);
  assert.equal(broken.errors.length, 1000);
});

test('CLI limits the number of printed issues', () => {
  const input = plain();
  for (let i = 0; i < 200_000; i++) input[`extra${i}`] = 1;
  const file = join(directory, 'many.json');
  writeFileSync(file, JSON.stringify(input));
  const cli = join(import.meta.dirname, '../src/cli.ts');
  const output = spawnSync(process.execPath, [cli, file], { encoding: 'utf8' });
  assert.equal(output.status, 1);
  assert.equal(output.stderr, '');
  assert.match(output.stdout, /950 more issue\(s\) omitted/);
  assert.match(output.stdout, /1000 or more error\(s\)/);
  assert.equal(output.stdout.match(/ error unknown_field/g)!.length, 50);
});

test('a size difference of exactly one centimetre is accepted', () => {
  // With a 0.3 m span, 0.31 - 0.3 is slightly more than 0.01 in binary floating point.
  const narrow = (w: number) => {
    const border = [
      { x: 0, y: 0 },
      { x: 0.3, y: 0 },
      { x: 0.3, y: 9 },
      { x: 0, y: 9 },
    ];
    return codes(importDraft({ ...draft(), w, border, barrier: [], cars: [] }));
  };
  for (const w of [0.31, 0.29]) assert.deepEqual(narrow(w), [], String(w));
  for (const w of [0.311, 0.289]) assert.deepEqual(narrow(w), ['draft_size_mismatch'], String(w));
});

test('kinds, text and list limits', () => {
  const codes = (change: (yard: any) => void): string[] => {
    const input = load('valid', 'obstacles.json');
    change(input.yard);
    const result = parseYardDocument(input);
    return result.ok ? [] : result.errors.map((e) => `${e.code} ${e.path}`);
  };
  assert.deepEqual(
    codes((y) => (y.obstacles[0].kind = 'fence')),
    ['invalid_type yard.obstacles[0].kind'],
  );
  assert.deepEqual(
    codes((y) => delete y.parkingZones[0].kind),
    ['missing_field yard.parkingZones[0].kind'],
  );
  assert.deepEqual(
    codes((y) => (y.barriers[0].thickness = 0)),
    ['invalid_size yard.barriers[0].thickness'],
  );
  assert.deepEqual(
    codes((y) => (y.barriers[0].thickness = 0.12)),
    [],
  );
  assert.deepEqual(
    codes((y) => (y.name = '   ')),
    ['invalid_text yard.name'],
  );
  assert.deepEqual(
    codes((y) => (y.name = 'a\0b')),
    ['invalid_text yard.name'],
  );
  assert.deepEqual(
    codes((y) => (y.name = '\ud800')),
    ['invalid_text yard.name'],
  );
  assert.deepEqual(
    codes((y) => (y.obstacles[0].label = 'x'.repeat(121))),
    ['invalid_text yard.obstacles[0].label'],
  );
  assert.deepEqual(
    codes((y) => (y.boundary.vertices = Array(1001).fill({ x: 0, y: 0 }))),
    ['too_many_items yard.boundary.vertices'],
  );
});

test('a parsed document keeps every field', () => {
  const input = load('valid', 'obstacles.json');
  input.yard.barriers[0].thickness = 0.2;
  input.yard.barriers[0].label = 'North fence';
  const result = parseYardDocument(input);
  assert.ok(result.ok);
  assert.deepEqual(result.document, input);
});
