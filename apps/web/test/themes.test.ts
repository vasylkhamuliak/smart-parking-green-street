import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, test } from 'vitest';
import { barColors, pickTheme, surfaces, themes } from '../src/theme/theme';

const root = join(import.meta.dirname, '../src');
const css = readFileSync(join(root, 'app/style.css'), 'utf8');
const pairs = [...css.matchAll(/^ {2}--([\w-]+): light-dark\((#\w+), (#\w+)\);$/gm)];
const tokens = {
  light: Object.fromEntries(pairs.map(([, name, light]) => [name, light!])),
  dark: Object.fromEntries(pairs.map(([, name, , dark]) => [name, dark!])),
};

/** Relative luminance from WCAG. */
function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const value = parseInt(hex.slice(i, i + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
function contrast(a: string, b: string) {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high! + 0.05) / (low! + 0.05);
}

describe.each(themes)('the %s theme', (theme) => {
  const token = tokens[theme];
  it.each([
    // Text and what lies under it.
    ['ink', ['paper', 'surface', 'soft', 'hover', 'ground', 'mass'], 4.5],
    ['muted', ['paper', 'surface', 'soft', 'hover'], 4.5],
    ['error', ['paper', 'surface', 'soft', 'hover'], 4.5],
    ['accent', ['surface', 'tint', 'hover'], 4.5],
    ['on', ['accent'], 4.5],
    ['line', ['paper'], 4.5],
    // Lines and symbols that carry meaning.
    ['line', ['ground', 'mass'], 3],
    ['accent', ['paper', 'ground', 'mass'], 3],
    // The edge tells where an outlined button ends.
    ['edge', ['surface', 'paper'], 3],
    ['free', ['ground', 'free-fill'], 3],
    ['heading', ['paint'], 3],
  ] as const)('%s is readable on %j', (front, backs, minimum) => {
    for (const back of backs)
      expect(contrast(token[front]!, token[back]!), `${front} on ${back}`).toBeGreaterThanOrEqual(minimum);
  });
  it('shows a car on the ground by its body or its outline', () =>
    expect(
      Math.max(contrast(token.paint!, token.ground!), contrast(token.shell!, token.ground!)),
    ).toBeGreaterThanOrEqual(3));
  it('gives the browser bar the header color', () => expect(surfaces[theme]).toBe(token.surface));
});

test('fixed colors exist only in the tokens', () => {
  expect(pairs.length).toBeGreaterThan(20);
  const color = /#[\da-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab)\(/i;
  const rest = pairs.reduce((text, [line]) => text.replace(line, ''), css);
  expect(rest.split('\n').filter((line) => color.test(line))).toEqual([]);
  const files = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((name) => /\.tsx?$/.test(name));
  const found = files.filter((name) => color.test(readFileSync(join(root, name), 'utf8')));
  // The browser bar takes a value, not a CSS variable.
  expect(found).toEqual([join('theme', 'theme.ts')]);
});

test('every used token exists', () => {
  const sources = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((name) => /\.(tsx?|css)$/.test(name));
  const used = sources.flatMap((name) =>
    [...readFileSync(join(root, name), 'utf8').matchAll(/var\(--([\w-]+)/g)].map((match) => match[1]!),
  );
  const known = new Set([...css.matchAll(/^ {2,4}--([\w-]+):/gm)].map((match) => match[1]!));
  expect([...new Set(used)].filter((name) => !known.has(name))).toEqual([]);
});

test('only a known stored theme counts', () => {
  expect(['light', 'dark', undefined, '', 'Dark', 'constructor'].map(pickTheme)).toEqual([
    'light',
    'dark',
    undefined,
    undefined,
    undefined,
    undefined,
  ]);
});

test('a stored theme colors the browser bar whatever the system setting is', () => {
  expect(barColors('dark').map(({ color }) => color)).toEqual([surfaces.dark, surfaces.dark]);
  expect(barColors(undefined).map(({ color }) => color)).toEqual([surfaces.light, surfaces.dark]);
});
