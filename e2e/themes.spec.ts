import type { Page } from '@playwright/test';
import en from '../apps/web/src/messages/en.json' with { type: 'json' };
import uk from '../apps/web/src/messages/uk.json' with { type: 'json' };
import {
  button,
  chooseLanguage,
  createViaApi,
  expect,
  field,
  fill,
  invented,
  map,
  onMap,
  open,
  status,
  test,
} from './support.ts';

// These tests choose the theme and the screen size themselves, so they run in one project only.
const cookie = async (page: Page) => (await page.context().cookies()).find((c) => c.name === 'spgs-theme')?.value;
const names = { light: uk.header.light, dark: uk.header.dark } as const;
const other = { light: 'dark', dark: 'light' } as const;
type Theme = keyof typeof names;

/** What is really on the screen: the header is dark or light, native controls agree, and so does the browser bar. */
async function expectTheme(page: Page, theme: Theme) {
  await expect(button(page, names[other[theme]])).toBeVisible();
  await expect(button(page, names[theme])).toHaveCount(0);
  const seen = await page.evaluate(() => {
    const light = (color: string) => {
      const [r = 0, g = 0, b = 0] = color.match(/[\d.]+/g)!.map(Number);
      return r + g + b > 382 ? 'light' : 'dark';
    };
    const probe = document.body.appendChild(document.createElement('div'));
    const paint = (color: string) => {
      probe.style.color = color;
      return light(getComputedStyle(probe).color);
    };
    const bar = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].filter(
      (meta) => matchMedia(meta.media).matches,
    );
    const result = {
      header: light(getComputedStyle(document.querySelector('header')!).backgroundColor),
      native: paint('Canvas'),
      bar: bar.map((meta) => paint(meta.content)),
    };
    probe.remove();
    return result;
  });
  expect(seen).toEqual({ header: theme, native: theme, bar: [theme] });
}

for (const system of ['light', 'dark'] as const)
  test.describe(`a ${system} system`, () => {
    test.use({ colorScheme: system });
    test('is followed until another theme is chosen', async ({ page, request }) => {
      const record = await createViaApi(request, invented('Двір'));
      const chosen = other[system];
      const html = page.locator('html');
      await open(page, record);
      await expectTheme(page, system);
      expect(await cookie(page), 'the system setting is not stored').toBeUndefined();
      await page.emulateMedia({ colorScheme: chosen });
      await expectTheme(page, chosen);
      await page.emulateMedia({ colorScheme: system });

      await button(page, names[chosen]).click();
      await expectTheme(page, chosen);
      expect(await cookie(page)).toBe(chosen);
      const response = await page.reload();
      expect(await response!.text(), 'the first response has the theme').toMatch(
        new RegExp(`<html[^>]* data-theme="${chosen}"`),
      );
      await expectTheme(page, chosen);

      // The system changes in the evening. The choice stays when it changes back.
      await page.emulateMedia({ colorScheme: chosen });
      await expectTheme(page, chosen);
      await page.emulateMedia({ colorScheme: system });
      await expectTheme(page, chosen);

      await button(page, names[system]).click();
      await expectTheme(page, system);
      expect(await cookie(page), 'back to the system setting').toBeUndefined();
      await expect(html).not.toHaveAttribute('data-theme');
      await page.emulateMedia({ colorScheme: chosen });
      await expectTheme(page, chosen);
    });
  });

test('a damaged cookie is ignored', async ({ page, baseURL }) => {
  await page.context().addCookies([{ name: 'spgs-theme', value: '"><b>', url: baseURL! }]);
  // With a saved yard this address moves on to its map, in the middle of the check.
  await page.route('**/api/yards{,?*}', (route) => route.fulfill({ json: { items: [], nextAfter: null } }));
  await page.goto('/yards');
  await expectTheme(page, 'light');
  await expect(page.locator('html')).not.toHaveAttribute('data-theme');
});

test('switching keeps unsaved edits, history, selection and the map position', async ({ page, request }) => {
  await open(page, await createViaApi(request, invented('Двір')));
  const address = page.url();
  await fill(page, uk.inspector.yardName, 'Нова назва');
  await button(page, uk.canvas.zoomIn).click();
  await button(page, uk.inspector.vertex.replace('{n}', '1')).click();
  await field(page, 'X').fill('1,5');
  const place = await page.getByTestId('vertex-2').boundingBox();
  await button(page, names.dark).click();
  await expectTheme(page, 'dark');
  await expect(status(page, uk.status.unsaved)).toBeVisible();
  await expect(field(page, 'X')).toHaveValue('1,5');
  expect(await page.getByTestId('vertex-2').boundingBox()).toEqual(place);
  expect(page.url()).toBe(address);
  await chooseLanguage(page, 'English');
  await expect(button(page, en.header.light), 'the language and the theme are independent').toBeVisible();
  for (const _ of [1, 2]) await button(page, en.header.undo).click();
  await expect(status(page, en.status.saved)).toBeAttached();
});

test('switching keeps an unfinished drawing', async ({ page }) => {
  await page.route('**/api/yards{,?*}', (route) => route.fulfill({ json: { items: [], nextAfter: null } }));
  await page.goto('/yards');
  await button(page, uk.start.create).click();
  await field(page, uk.newYard.name).fill('Чернетка');
  await button(page, uk.newYard.submitPoints).click();
  for (const [x, y] of [
    [0.3, 0.3],
    [0.7, 0.3],
    [0.7, 0.7],
  ] as const) {
    const p = await onMap(page, x, y);
    await page.mouse.click(p.x, p.y);
  }
  await button(page, names.dark).click();
  await expect(map(page).locator('g > circle[fill="var(--surface)"]')).toHaveCount(3);
  await button(page, uk.canvas.done).click();
  await expect(page.getByTestId(/^vertex-/)).toHaveCount(3);
});

/** Visible text and field values with a contrast below 4.5:1 to the nearest filled element behind them. */
const faint = (page: Page) =>
  page.evaluate(() => {
    const parse = (color: string) => color.match(/[\d.]+/g)!.map(Number);
    const luminance = (rgb: number[]) => {
      const [r, g, b] = rgb.slice(0, 3).map((n) => {
        const value = n / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const found: string[] = [];
    let checked = 0;
    const scope = document.querySelector('dialog[open]') ?? document.body;
    for (const node of scope.querySelectorAll<HTMLElement>('*:not(svg, svg *, option, script, style)')) {
      const text = [...node.childNodes].some((child) => child.nodeType === 3 && child.textContent!.trim());
      if ((!text && !node.matches('input, select')) || !node.checkVisibility() || node.closest(':disabled')) continue;
      let back: Element | null = node;
      while (back && (parse(getComputedStyle(back).backgroundColor)[3] ?? 1) < 1) back = back.parentElement;
      const [low, high] = [
        luminance(parse(getComputedStyle(node).color)),
        luminance(parse(getComputedStyle(back ?? document.documentElement).backgroundColor)),
      ].sort((a, b) => a - b);
      checked++;
      const ratio = (high! + 0.05) / (low! + 0.05);
      if (ratio < 4.5) found.push(`${node.tagName}.${node.className} "${node.textContent}" ${ratio.toFixed(2)}`);
    }
    return checked ? found : ['no text was checked'];
  });

for (const theme of ['light', 'dark'] as const)
  for (const [device, use] of [
    ['desktop', {}],
    ['phone', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }],
  ] as const)
    test.describe(`${theme} on a ${device}`, () => {
      test.use({ ...use, colorScheme: theme, allowedErrors: [/503/] });
      test('text is readable on every screen', async ({ page }) => {
        const readable = async (screen: string) => expect(await faint(page), screen).toEqual([]);
        const expand = async () => {
          if (device === 'phone' && !(await page.locator('.inspector.expanded').count()))
            await page.locator('.tabs .mobile').click();
        };
        let release = () => {};
        const held = new Promise<void>((resolve) => (release = resolve));
        await page.route('**/api/yards{,?*}', async (route) => {
          await held;
          await route.fulfill({ json: { items: [], nextAfter: null } });
        });
        await page.goto('/yards');
        await expectTheme(page, theme);
        await readable('loading');
        release();
        await button(page, uk.start.create).click();
        await button(page, uk.newYard.rectangle).click();
        await readable('new yard');
        await button(page, uk.app.close).click();
        await readable('start');
        await button(page, uk.start.demo).click();
        await expect(page.getByTestId(/^vehicle-/)).toHaveCount(19);
        await button(page, uk.tools.obstacles).click();
        await readable('objects to place');
        await button(page, uk.kinds.building).click();
        await readable('placing a building');
        await button(page, uk.canvas.cancel).click();
        await button(page, uk.inspector.objects).click();
        await readable('object list');
        await button(page, `${uk.inspector.car} 1`).click();
        await expand();
        await readable('a car');
        await field(page, 'X').fill('-20');
        await field(page, 'X').press('Enter');
        await expect(page.getByTestId('notices')).toBeVisible();
        await page.getByTestId('notices').click();
        await readable('list of warnings');
        await button(page, uk.app.close).click();
        await page.unroute('**/api/yards{,?*}');
        await page.route('**/api/yards{,?*}', (route) => route.fulfill({ status: 503, json: {} }));
        await button(page, uk.header.save).click();
        await expect(page.locator('.failure')).toBeVisible();
        await readable('failed save');
      });
    });
