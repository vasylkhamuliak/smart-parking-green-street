import { expect, test } from 'vitest';
import { parseYardDocument } from '@spgs/yard';
import { demoYard } from '../src/editor/demo';

test('the demo has 15-20 placed cars and no errors or warnings', () => {
  const doc = demoYard();
  expect(parseYardDocument(doc)).toMatchObject({ ok: true, warnings: [] });
  expect(doc.snapshot!.positions.length).toBeGreaterThanOrEqual(15);
  expect(doc.snapshot!.positions.length).toBeLessThanOrEqual(20);
});

test('every opened demo gets its own id', () => {
  const [a, b] = [demoYard(), demoYard()];
  expect(a.yard.id).not.toBe(b.yard.id);
  expect(a.snapshot!.yardId).toBe(a.yard.id);
});
