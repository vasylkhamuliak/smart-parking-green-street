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
  stored,
  test,
  unique,
  yardName,
} from './support.ts';

// These tests choose the language themselves, so they run in one project only.
const catalogs = { uk, en };
const cookie = async (page: Page) => (await page.context().cookies()).find((c) => c.name === 'spgs-locale')?.value;

for (const [browser, language] of [
  ['uk-UA', 'uk'],
  ['en-US', 'en'],
  ['de-DE', 'en'],
] as const)
  test.describe(`a ${browser} browser`, () => {
    test.use({ locale: browser });
    test(`opens in ${language}, and a stored choice wins after a reload`, async ({ page, request }) => {
      const record = await createViaApi(request, invented('Двір'));
      const other = language === 'uk' ? 'en' : 'uk';
      const html = page.locator('html');
      await page.goto(`/yards/${record.id}/edit`);
      await expect(html).toHaveAttribute('lang', language);
      await expect(page).toHaveTitle(catalogs[language].app.title);
      await expect(status(page, catalogs[language].status.saved)).toBeAttached();
      expect(await cookie(page), 'the browser language is not stored').toBeUndefined();

      await chooseLanguage(page, other === 'en' ? 'English' : 'Українська');
      await expect(html).toHaveAttribute('lang', other);
      await expect(page).toHaveTitle(catalogs[other].app.title);
      expect(await cookie(page)).toBe(other);

      const response = await page.reload();
      expect(await response!.text(), 'the first response has the language').toContain(`<html lang="${other}"`);
      await expect(status(page, catalogs[other].status.saved)).toBeAttached();
      await expect(page.getByText(record.document.yard.name).first(), 'user text stays').toBeVisible();
    });
  });

test('a damaged cookie is ignored', async ({ page, baseURL }) => {
  await page.context().addCookies([{ name: 'spgs-locale', value: 'xx', url: baseURL! }]);
  // With a saved yard this address moves on to its map, in the middle of the check.
  await page.route('**/api/yards{,?*}', (route) => route.fulfill({ json: { items: [], nextAfter: null } }));
  await page.goto('/yards');
  await expect(page.locator('html')).toHaveAttribute('lang', 'uk');
});

test('switching keeps unsaved edits, history, selection and the address after the first save', async ({
  page,
  request,
}) => {
  await page.route('**/api/yards{,?*}', (route) =>
    route.request().method() === 'GET' ? route.fulfill({ json: { items: [], nextAfter: null } }) : route.continue(),
  );
  await page.goto('/yards');
  await button(page, uk.start.demo).click();
  await button(page, uk.header.save).click();
  await expect(status(page, uk.status.saved)).toBeVisible();
  const address = page.url();
  const id = address.split('/').at(-2)!;

  const name = unique('Моя назва');
  await fill(page, uk.inspector.yardName, name);
  await page.getByTestId('vehicle-car-1').click();
  await fill(page, 'X', 4.8);
  await button(page, uk.canvas.zoomIn).click();
  const place = await page.getByTestId('vehicle-car-1').boundingBox();
  await field(page, uk.inspector.label).fill('Синя');

  await chooseLanguage(page, 'English');
  await expect(status(page, en.status.unsaved)).toBeVisible();
  await expect(yardName(page)).toHaveCount(0);
  await expect(button(page, en.yards.title)).toHaveText(name);
  await expect(field(page, 'X')).toHaveValue('4.8');
  await expect(field(page, en.inspector.label)).toHaveValue('Синя');
  expect(await page.getByTestId('vehicle-car-1').boundingBox()).toEqual(place);
  expect(page.url()).toBe(address);
  expect((await stored(request, id)).revision, 'switching saves nothing').toBe(1);

  for (const _ of [1, 2]) await button(page, en.header.undo).click();
  await expect(field(page, 'X')).toHaveValue('4.6');
  for (const _ of [1, 2]) await button(page, en.header.redo).click();
  await button(page, en.header.save).click();
  await expect(status(page, en.status.saved)).toBeVisible();
  const saved = (await stored(request, id)).document;
  expect(saved.yard.name).toBe(name);
  expect(saved.snapshot!.vehicles[0]!.label).toBe('Синя');
  expect(saved.snapshot!.positions[0]!.center.x).toBe(4.8);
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
  await expect(map(page).locator('g > circle[fill="var(--surface)"]')).toHaveCount(3);
  await chooseLanguage(page, 'English');
  await expect(map(page)).toHaveCount(0);
  await button(page, en.canvas.done).click();
  await expect(page.getByTestId(/^vertex-/)).toHaveCount(3);
  await expect(button(page, en.yards.title)).toHaveText('Чернетка');
});

test.describe('a failed save', () => {
  test.use({ allowedErrors: [/503/] });
  test('changes its message with the language', async ({ page, request }) => {
    await open(page, await createViaApi(request, invented('Двір')));
    await page.route('**/api/yards/*', (route) => route.fulfill({ status: 503, json: {} }));
    await fill(page, uk.inspector.yardName, 'Нова назва');
    await button(page, uk.header.save).click();
    await expect(page.locator('.failure')).toContainText(uk.saveError.internal);
    await chooseLanguage(page, 'English');
    await expect(page.locator('.failure')).toContainText(en.saveError.internal);
    await expect(button(page, en.saveError.again)).toBeVisible();
  });
});

test('both decimal separators work in both languages', async ({ page, request }) => {
  await open(page, await createViaApi(request, invented('Двір')));
  for (const [language, shown] of [
    ['uk', '2,5'],
    ['en', '2.5'],
  ] as const) {
    if (language === 'en') await chooseLanguage(page, 'English');
    const text = catalogs[language].inspector;
    for (const typed of ['2,5', '2.5']) {
      await button(page, text.vertex.replace('{n}', '1')).click();
      await field(page, 'X').fill('1');
      await field(page, 'X').press('Enter');
      await field(page, 'X').fill(typed);
      await field(page, 'X').press('Enter');
      await expect(field(page, 'X')).toHaveValue(shown);
      await button(page, text.back).click();
    }
  }
});

test('the save status has text next to a narrow side panel', async ({ page, request }) => {
  await page.setViewportSize({ width: 768, height: 800 });
  await open(page, await createViaApi(request, invented('Дуже довга назва двору для вузького екрана')));
  await fill(page, uk.inspector.yardName, unique('Дуже довга назва двору для вузького екрана'));
  await expect(page.locator('.status span')).toBeVisible();
  expect(await misfits(page)).toEqual([]);
});

/** Controls that leave the screen, and text cut inside its control. Long yard names may be shortened. */
const misfits = (page: Page) =>
  page.evaluate(() => {
    const problems: string[] = [];
    const { clientWidth: width, clientHeight: height } = document.documentElement;
    if (document.documentElement.scrollWidth > width) problems.push('page scrolls sideways');
    const root = document.querySelector('dialog[open]') ?? document;
    for (const node of root.querySelectorAll<HTMLElement>('button, h1, h2, h3, p, label, select, dt, dd, .status')) {
      const box = node.getBoundingClientRect();
      if (!box.width || !node.checkVisibility()) continue;
      const name = `${node.tagName} "${node.getAttribute('aria-label') ?? node.textContent!.trim()}"`;
      if (box.left < -0.5 || box.right > width + 0.5) problems.push(`${name} is outside the screen`);
      const scrolls = node.closest('.scroll, dialog');
      if (!scrolls && (box.top < -0.5 || box.bottom > height + 0.5)) problems.push(`${name} is above or below`);
      if (!node.matches('.yard-name, .mobile') && node.scrollWidth > node.clientWidth + 1)
        problems.push(`${name} is cut`);
    }
    return problems;
  });

for (const width of [390, 320])
  for (const language of ['uk', 'en'] as const)
    test.describe(`${language} at ${width} px`, () => {
      test.use({ viewport: { width, height: 700 }, hasTouch: true, isMobile: true, allowedErrors: [/409|503/] });
      test('labels fit on every screen', async ({ page, baseURL }) => {
        const text = catalogs[language];
        const expand = async () => {
          if (!(await page.locator('.inspector.expanded').count())) await page.locator('.tabs .mobile').click();
        };
        const fits = async (screen: string) => expect(await misfits(page), screen).toEqual([]);
        await page.context().addCookies([{ name: 'spgs-locale', value: language, url: baseURL! }]);
        await page.route('**/api/yards{,?*}', (route) => route.fulfill({ json: { items: [], nextAfter: null } }));
        await page.goto('/yards');
        await expect(button(page, text.start.create)).toBeVisible();
        await fits('start');
        await button(page, text.start.create).click();
        await button(page, text.newYard.rectangle).click();
        await fits('new yard');
        await field(page, text.newYard.name).fill('Двір');
        await button(page, text.newYard.points).click();
        await button(page, text.newYard.submitPoints).click();
        await fits('drawing the outline');
        await button(page, text.canvas.cancel).click();
        await button(page, text.app.close).click();

        await button(page, text.start.demo).click();
        await expect(page.getByTestId(/^vehicle-/)).toHaveCount(19);
        await fits('editor');
        for (const list of ['entrances', 'barriers', 'obstacles', 'parkingZones'] as const) {
          await button(page, text.tools[list]).click();
          await fits(list);
          const last = page.getByRole('dialog').locator('.object-list button').last();
          await last.click();
          await fits(`placing: ${list}`);
          await button(page, text.canvas.cancel).click();
        }
        await button(page, text.inspector.objects).click();
        await fits('object list');
        await button(page, text.demo.guests).click();
        await expand();
        await fits('zone');
        await button(page, text.inspector.side.replace('{n}', '1')).click();
        await fits('side');
        for (const name of [`${text.kinds.both} 1`, `${text.kinds.fence} 2`, `${text.inspector.car} 1`]) {
          await button(page, text.inspector.objects).click();
          await button(page, name).click();
          await expand();
          await fits(name);
        }
        // Outside the yard, so a warning appears too.
        await field(page, 'X').fill('-20');
        await field(page, 'X').press('Enter');
        await page.locator('.tabs .mobile').click();
        await expect(page.getByTestId('notices')).toBeVisible();
        await fits('a warning');
        await page.getByTestId('notices').click();
        await fits('list of warnings');
        await button(page, text.app.close).click();

        await page.unroute('**/api/yards{,?*}');
        await page.route('**/api/yards{,?*}', (route) => route.fulfill({ status: 503, json: {} }));
        await button(page, text.header.save).click();
        await expect(page.locator('.failure')).toBeVisible();
        await fits('failed save');
      });
    });

test('the unsaved demo follows the language, and its untouched copy closes without a question', async ({ page }) => {
  await page.goto('/demo/edit');
  const name = page.locator('.yard-name');
  await expect(name).toHaveText('Липовий двір');
  await chooseLanguage(page, 'English');
  await expect(name).toHaveText('Linden Yard');
  await expect(page.getByRole('application')).toContainText('Playground');
  await expect(page.getByRole('application')).not.toContainText(/[а-яіїєґ]/i);
  await chooseLanguage(page, 'Українська');
  await expect(name).toHaveText('Липовий двір');
  await name.click();
  await expect(page).toHaveURL('/');
});

test('the language menu marks the selection and supports keyboard and outside dismissal @phone', async ({ page }) => {
  await page.goto('/?home');
  const trigger = page.getByRole('button', { name: 'Мова, Українська' });
  const menu = page.getByRole('menu');
  const ukItem = page.getByRole('menuitemradio', { name: 'Українська' });
  const enItem = page.getByRole('menuitemradio', { name: 'English' });
  const box = await trigger.boundingBox();
  expect(Math.min(box!.height, box!.width)).toBeGreaterThanOrEqual(44);
  await trigger.press('Enter');
  await expect(ukItem).toBeFocused();
  await expect(ukItem).toHaveAttribute('aria-checked', 'true');
  await expect(enItem).toHaveAttribute('aria-checked', 'false');
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(trigger).toBeFocused();
  await trigger.click();
  // The open menu can cover the middle of the heading, so the click goes to its corner.
  await page.getByRole('heading', { level: 1 }).click({ position: { x: 5, y: 5 } });
  await expect(menu).toBeHidden();
  await trigger.press('ArrowDown');
  await expect(ukItem).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(enItem).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  const english = page.getByRole('button', { name: 'Language, English' });
  await expect(english).toBeFocused();
  await english.click();
  await expect(enItem).toHaveAttribute('aria-checked', 'true');
  await ukItem.click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'uk');
});
