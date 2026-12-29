import { expect, test } from 'vitest';
import { parseYardDocument } from '@spgs/yard';
import { createTranslator } from 'next-intl';
import { demoYard as create } from '../src/editor/demo';
import type { Locale } from '../src/i18n/locale';
import { catalogs } from '../src/i18n/messages';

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
