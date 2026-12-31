import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { SCENE_LIMITS, parseYardDocument, parseYardScene, scenePrompt, sceneSchema } from '../src/index.ts';

const read = (path: string): unknown => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const demo = () => read('../fixtures/scene/demo.json') as Record<string, unknown>;
const plan = parseYardDocument(read('../fixtures/valid/demo.json'));
const yard = plan.ok ? plan.document.yard : undefined;

const codes = (input: unknown) => {
  const result = parseYardScene(input, yard);
  return result.ok ? [] : result.errors.map((e) => `${e.code} ${e.path}`);
};

test('the demo scene fits the demo yard without warnings', () => {
  const result = parseYardScene(demo(), yard);
  assert.ok(result.ok);
  assert.deepEqual(result.warnings, []);
  assert.deepEqual(result.scene, demo());
});

test('refuses other versions, unknown fields and unknown materials', () => {
  assert.deepEqual(codes({ ...demo(), sceneVersion: 2 }), ['unsupported_version sceneVersion']);
  assert.deepEqual(codes({ ...demo(), script: 'x' }), ['unknown_field script']);
  assert.deepEqual(codes({ ...demo(), ground: 'lava' }), ['invalid_type ground']);
  assert.deepEqual(codes(null), ['invalid_type ']);
});

test('limits lists, outlines and heights', () => {
  const tree = { kind: 'bush', at: { x: 1, y: 1 }, height: 1, crown: 1 };
  const many = Array.from({ length: SCENE_LIMITS.trees + 1 }, () => tree);
  assert.deepEqual(codes({ ...demo(), trees: many }), ['too_many_items trees']);
  assert.deepEqual(codes({ ...demo(), trees: [{ ...tree, height: 500 }] }), ['invalid_size trees[0].height']);
  const polygon = Array.from({ length: SCENE_LIMITS.vertices + 1 }, (_, i) => ({ x: i, y: i * i }));
  assert.deepEqual(codes({ ...demo(), surfaces: [{ material: 'grass', polygon }] }), [
    'too_many_items surfaces[0].polygon',
  ]);
});

test('a building names the plan or has its own outline, and has a safe colour', () => {
  const look = { height: 5, wall: 'brick', roof: 'flat' };
  assert.deepEqual(codes({ ...demo(), buildings: [look] }), ['invalid_type buildings[0]']);
  assert.deepEqual(codes({ ...demo(), buildings: [{ ...look, obstacleId: 'building-1', wallColor: 'url(x)' }] }), [
    'invalid_text buildings[0].wallColor',
  ]);
});

test('a building that the plan does not have is a warning', () => {
  const buildings = [{ obstacleId: 'gone', height: 5, wall: 'brick', roof: 'flat' }];
  const result = parseYardScene({ ...demo(), buildings }, yard);
  assert.ok(result.ok);
  assert.deepEqual(
    result.warnings.map((w) => w.code),
    ['scene_unknown_building'],
  );
});

test('the AI prompt carries the geometry and the schema, and no names or cars', () => {
  assert.ok(yard);
  const prompt = scenePrompt(yard);
  assert.ok(prompt.includes('"playground-1"'));
  assert.ok(prompt.includes(JSON.stringify(sceneSchema())));
  assert.ok(!prompt.includes(yard.name));
  for (const { label } of yard.obstacles) if (label) assert.ok(!prompt.includes(label));
});

test('the schema asks for the fields that the validator reads', () => {
  assert.deepEqual(Object.keys(sceneSchema().properties), Object.keys(demo()));
});
