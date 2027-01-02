import { randomUUID } from 'node:crypto';
import {
  expect,
  test as base,
  type APIRequestContext,
  type APIResponse,
  type Locator,
  type Page,
} from '@playwright/test';
import type { StoredYard } from '../packages/shared/src/index.ts';
import en from '../apps/web/src/messages/en.json' with { type: 'json' };
import uk from '../apps/web/src/messages/uk.json' with { type: 'json' };
import { createYard } from '../packages/yard/src/edit.ts';
import type { Point, YardDocument } from '../packages/yard/src/model.ts';

export { expect };

/**
 * Every test fails on a console error, a page error or a request to another
 * host. Tests that provoke an HTTP failure name the expected message.
 */
export const test = base.extend<{ allowedErrors: RegExp[]; guard: void }>({
  storageState: async ({}, use) => use(JSON.parse(process.env.SPGS_TEST_STORAGE ?? '{"cookies":[],"origins":[]}')),
  allowedErrors: async ({}, use) => use([]),
  guard: [
    async ({ page, baseURL, allowedErrors }, use) => {
      const errors: string[] = [];
      const foreign: string[] = [];
      const origin = new URL(baseURL!).origin;
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text());
      });
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('request', (r) => {
        const url = new URL(r.url());
        if (url.protocol.startsWith('http') && url.origin !== origin) foreign.push(r.url());
      });
      await use();
      expect(
        errors.filter((text) => !allowedErrors.some((allowed) => allowed.test(text))),
        'console errors',
      ).toEqual([]);
      expect(foreign, 'requests to other hosts').toEqual([]);
    },
    { auto: true },
  ],
});

export const rect = (width: number, depth: number): Point[] => [
  { x: 0, y: 0 },
  { x: width, y: 0 },
  { x: width, y: depth },
  { x: 0, y: depth },
];
export const unique = (name: string) => `${name} ${randomUUID().slice(0, 8)}`;
export const invented = (name: string, vertices = rect(30, 20)): YardDocument => ({
  yard: createYard(randomUUID(), unique(name), vertices),
});

export async function createViaApi(request: APIRequestContext, document: YardDocument): Promise<StoredYard> {
  const response = await request.post('/api/yards', {
    headers: { Origin: new URL(test.info().project.use.baseURL!).origin },
    data: { document },
  });
  expect(response.status()).toBe(201);
  return response.json();
}
export async function stored(request: APIRequestContext, id: string): Promise<StoredYard> {
  const response = await request.get('/api/yards/' + id);
  expect(response.status()).toBe(200);
  return response.json();
}
export async function saveViaApi(
  request: APIRequestContext,
  record: StoredYard,
  change: (document: YardDocument) => void,
): Promise<StoredYard> {
  const document = structuredClone(record.document);
  change(document);
  const response = await request.put('/api/yards/' + record.id, {
    headers: { Origin: new URL(test.info().project.use.baseURL!).origin },
    data: { revision: record.revision, document },
  });
  expect(response.status()).toBe(200);
  return response.json();
}

type Messages = { [key: string]: string | Messages };
const flat = (tree: Messages): string[] =>
  Object.values(tree).flatMap((value) => (typeof value === 'string' ? [value] : flat(value)));
const english = flat(en);
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// "Вершина {n}" becomes a pattern, so "Вершина 3" is found too. Plurals are not used in these tests.
const pairs = flat(uk).map((text, i) => ({
  pattern: new RegExp(
    '^' +
      text
        .split(/\{\w+\}/)
        .map(escape)
        .join('(.+)') +
      '$',
  ),
  source: text,
  target: english[i]!,
}));

export const isEnglish = () => test.info().project.use.locale?.startsWith('en') ?? false;

/**
 * Tests name controls in Ukrainian. In the English projects this returns the English text of the same message.
 * Text that is in no message, such as a yard name, stays as it is.
 */
export function tr(text: string): string {
  if (!isEnglish()) return text;
  if (/^-?\d+,\d+$/.test(text)) return text.replace(',', '.');
  const exact = pairs.filter(({ source }) => source === text);
  const found = new Set(exact.map(({ target }) => target));
  for (const { pattern, target } of exact.length ? [] : pairs) {
    const match = pattern.exec(text);
    if (match) {
      let i = 1;
      found.add(target.replace(/\{\w+\}/g, () => tr(match[i++]!.replace(/(\d),(\d)/g, '$1.$2'))));
    }
  }
  if (found.size > 1) throw new Error(`"${text}" has several translations: ${[...found].join(', ')}`);
  if (found.size) return [...found][0]!;
  // "Будівля 1" is a kind and a number.
  const numbered = /^(.+) (\d+)$/.exec(text);
  return numbered ? `${tr(numbered[1]!)} ${numbered[2]}` : text;
}

/**
 * Sends a sign-in or a registration. The server takes 60 of them in a minute from everybody together, and parallel
 * tests can spend that, so a refusal waits for the next minute.
 */
export async function patiently(send: () => Promise<APIResponse>): Promise<APIResponse> {
  for (;;) {
    const response = await send();
    if (response.status() !== 429) return response;
    test.setTimeout(test.info().timeout + 5_000);
    await new Promise((resolve) => setTimeout(resolve, 5_000));
  }
}

export const map = (page: Page) => page.getByRole('application', { name: tr('Карта двору') });
export const button = (page: Page, name: string) => page.getByRole('button', { name: tr(name), exact: true });
export const field = (page: Page, name: string) => page.getByRole('textbox', { name: tr(name), exact: true });
export const status = (page: Page, name: string) => page.getByRole('status', { name: tr(name), exact: true });
export const yardName = (page: Page) => button(page, 'Двори');

/** The start page of a new yard, behind the form that opens with it. */
export async function startPage(page: Page) {
  await page.goto('/yards/new');
  await expect(page.getByRole('dialog', { name: tr('Новий двір') })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

export async function open(page: Page, record: StoredYard) {
  await page.goto(`/yards/${record.id}/edit`);
  await expect(yardName(page)).toHaveText(record.document.yard.name);
  await expect(page.getByTestId('edge-0')).toBeAttached();
}

export async function fill(page: Page, label: string, value: string | number) {
  const input = field(page, label);
  await input.fill(isEnglish() ? String(value) : String(value).replace('.', ','));
  await input.press('Enter');
}

/** Saves and returns the id from the address, which a new yard gets only now. */
export async function save(page: Page): Promise<string> {
  await button(page, 'Зберегти').click();
  await expect(status(page, 'Збережено')).toBeVisible();
  await expect(page).toHaveURL(/\/yards\/[^/?]+\/edit/);
  return new URL(page.url()).pathname.split('/').at(-2)!;
}

export async function centre(locator: Locator): Promise<Point> {
  const box = (await locator.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** World to screen mapping, read from the handles of two diagonal corners of a rectangle. */
export async function mapper(page: Page, vertices: Point[]) {
  const a = await centre(page.getByTestId('vertex-0'));
  const c = await centre(page.getByTestId('vertex-2'));
  const scale = (c.x - a.x) / (vertices[2]!.x - vertices[0]!.x);
  const at = (p: Point): Point => ({
    x: a.x + (p.x - vertices[0]!.x) * scale,
    y: a.y + (p.y - vertices[0]!.y) * scale,
  });
  return { at, scale };
}

export async function drag(page: Page, from: Point, to: Point) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await page.mouse.up();
}

/** A point of the map canvas given as fractions of its size. */
export async function onMap(page: Page, x: number, y: number): Promise<Point> {
  const box = (await map(page).boundingBox())!;
  return { x: box.x + box.width * x, y: box.y + box.height * y };
}

/** A real tap on a touch device, a real click otherwise. */
export async function press(page: Page, p: Point, touch: boolean) {
  if (touch) await page.touchscreen.tap(p.x, p.y);
  else await page.mouse.click(p.x, p.y);
}

export async function chooseLanguage(page: Page, name: string) {
  const trigger = page.getByRole('button', { name: /^(Мова|Language),/ });
  await trigger.click();
  await page.getByRole('menuitemradio', { name, exact: true }).click();
  await expect(trigger).toHaveAccessibleName(new RegExp(name + '$'));
}
