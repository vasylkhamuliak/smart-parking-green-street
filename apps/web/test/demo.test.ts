import { expect, test } from 'vitest';
import { parkingSpaces, parseYardDocument } from '@spgs/yard';
import { createTranslator } from 'next-intl';
import { demoYard as create } from '../src/editor/demo';
import { demoSource } from '../src/parking/demo-source';
import type { Locale } from '../src/i18n/locale';
import { catalogs } from '../src/i18n/locale';

const demoYard = (locale: Locale = 'uk') =>
  create(createTranslator({ locale, messages: catalogs[locale], namespace: 'demo' }));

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

test('the demo is named in the current language', () => {
  expect(demoYard('uk').yard.name).toBe('Липовий двір');
  const english = demoYard('en');
  expect(english.yard.name).toBe('Linden Yard');
  expect(JSON.stringify(english)).not.toMatch(/\p{Script=Cyrillic}/u);
});

test('the visitor administers the demo yard, so three cars are not the limit', async () => {
  const source = demoSource(createTranslator({ locale: 'uk', messages: catalogs.uk, namespace: 'demo' }));
  const { yard } = (await source.yard()).document;
  let { marks } = await source.state();
  // An empty yard first, so that the places do not depend on how full the demo is.
  for (const { id } of marks) ({ marks } = await source.change(`parking/${id}/leave`, {}, 'POST'));
  for (const { center, headingDeg } of parkingSpaces(yard).slice(0, 4)) {
    const body = { id: crypto.randomUUID(), carId: null, x: center.x, y: center.y, headingDeg };
    ({ marks } = await source.change('parking', body, 'POST'));
  }
  expect(marks.filter((mark) => mark.own)).toHaveLength(4);
});
