import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createTranslator } from 'next-intl';
import { describe, expect, it, test } from 'vitest';
import { format } from '../src/editor/view';
import { catalogs, locales, pickLocale } from '../src/i18n/locale';

type Tree = { [key: string]: string | Tree };
const flat = (tree: Tree, prefix = ''): [string, string][] =>
  Object.entries(tree).flatMap(([key, value]) =>
    typeof value === 'string' ? [[prefix + key, value] as [string, string]] : flat(value, prefix + key + '.'),
  );
const parameters = (message: string) => [...new Set([...message.matchAll(/\{(\w+)[,}]/g)].map((m) => m[1]))].sort();

describe('message files', () => {
  const uk = new Map(flat(catalogs.uk));
  it.each(locales)('has matching keys, values and parameters in %s', (locale) => {
    const messages = new Map(flat(catalogs[locale]));
    expect([...messages.keys()].sort()).toEqual([...uk.keys()].sort());
    for (const [key, source] of uk) {
      const text = messages.get(key)!;
      expect(text.trim(), key).not.toBe('');
      expect(parameters(text), key).toEqual(parameters(source));
    }
  });
  it('have no Ukrainian text in English', () => {
    for (const [key, text] of flat(catalogs.en)) expect(text, key).not.toMatch(/\p{Script=Cyrillic}/u);
  });
  it('put no quotes around a name, which may have its own', () => {
    for (const locale of locales)
      for (const [key, text] of flat(catalogs[locale])) expect(text, key).not.toMatch(/[«“"]\{/);
  });
  it.each(locales)('have every plural form in %s', (locale) => {
    const forms = new Intl.PluralRules(locale).resolvedOptions().pluralCategories;
    for (const [key, text] of flat(catalogs[locale]))
      if (text.includes(', plural,')) for (const form of forms) expect(text, key).toContain(form + ' {');
  });
});

test('interface text stays in the message files', () => {
  const root = join(import.meta.dirname, '../src');
  const files = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((name) => /\.tsx?$/.test(name));
  expect(files.length).toBeGreaterThan(20);
  const found = files.filter((name) => /\p{Script=Cyrillic}/u.test(readFileSync(join(root, name), 'utf8')));
  expect(found).toEqual([]);
});

test('plurals follow the language', () => {
  const uk = createTranslator({ locale: 'uk', messages: catalogs.uk, namespace: 'notices' });
  const en = createTranslator({ locale: 'en', messages: catalogs.en, namespace: 'notices' });
  expect([1, 3, 5, 21, 112].map((count) => uk('count', { count }))).toEqual([
    '1 зауваження',
    '3 зауваження',
    '5 зауважень',
    '21 зауваження',
    '112 зауважень',
  ]);
  expect([1, 3].map((count) => en('count', { count }))).toEqual(['1 notice', '3 notices']);
});

test('numbers follow the language', () => {
  expect(format(1412.5, 'uk')).toBe('1412,5');
  expect(format(1412.5, 'en')).toBe('1412.5');
});

describe('the first language', () => {
  it.each([
    [undefined, 'uk-UA,uk;q=0.9,en;q=0.8', 'uk'],
    [undefined, 'en-GB,en;q=0.9,uk;q=0.8', 'en'],
    [undefined, 'en;q=0.5, uk;q=0.9', 'uk'],
    [undefined, 'pl,uk;q=0.7', 'uk'],
    [undefined, 'uk;q=0,de', 'en'],
    [undefined, 'de-DE', 'en'],
    [undefined, '*', 'en'],
    [undefined, null, 'en'],
    ['uk', 'en', 'uk'],
    ['en', 'uk', 'en'],
    ['constructor', 'uk', 'uk'],
    ['', 'uk', 'uk'],
  ] as const)('cookie %s with %s gives %s', (cookie, header, expected) =>
    expect(pickLocale(cookie, header)).toBe(expected),
  );
});
