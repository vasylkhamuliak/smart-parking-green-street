import type { YardDocument } from '../packages/yard/src/model.ts';
import demo from '../packages/yard/fixtures/valid/demo.json' with { type: 'json' };
import { createViaApi, expect, test, tr } from './support.ts';

test('an administrator reads observed and unknown minutes in both themes @phone', async ({ page, request }) => {
  const { yard: layout } = structuredClone(demo) as YardDocument;
  const yard = await createViaApi(request, { yard: { ...layout, id: crypto.randomUUID() } });
  const metric = (observed: number) => ({
    occupiedMinutes: observed,
    unknownMinutes: 60 - observed,
    coverage: observed / 60,
    averageOccupied: observed / 60,
  });
  await page.route(`**/api/yards/${yard.id}/statistics?**`, (route) =>
    route.fulfill({
      json: {
        status: 'ok',
        day: '2026-01-01',
        timezone: 'Europe/Kyiv',
        meanSessionMinutes: 60,
        hours: Array.from({ length: 24 }, (_, index) => ({
          start: new Date(Date.UTC(2025, 11, 31, 22 + index)).toISOString(),
          localHour: `${String(index).padStart(2, '0')}:00`,
          offsetMinutes: 120,
          durationMinutes: 60,
          yard: metric(index === 1 ? 30 : 0),
          spaces: { 'space-1': metric(index === 1 ? 30 : 0) },
        })),
      },
    }),
  );
  await page.goto(`/yards/${yard.id}`);
  // The header has the same link in its closed menu.
  await page
    .locator('.parking-panel')
    .getByRole('link', { name: tr('Керувати двором') })
    .click();
  await page.getByRole('link', { name: tr('Статистика') }).click();
  await expect(page.getByRole('heading', { name: tr('Статистика двору') })).toBeVisible();
  const chart = page.getByRole('list', { name: tr('Погодинні спостереження паркування') });
  await expect(chart.getByRole('listitem')).toHaveCount(24);
  await expect(chart.getByLabel(/01:00.*30/)).toBeVisible();
  await page.getByLabel(tr('Ділянка')).selectOption('space-1');
  await expect(chart.getByLabel(/01:00.*30/)).toBeVisible();
  const light = await chart
    .locator('.statistics-track span')
    .nth(1)
    .evaluate((node) => getComputedStyle(node).backgroundColor);
  await page.emulateMedia({ colorScheme: 'dark' });
  const dark = await chart
    .locator('.statistics-track span')
    .nth(1)
    .evaluate((node) => getComputedStyle(node).backgroundColor);
  expect(dark).not.toBe(light);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(
    true,
  );
});

test('hours that have not begun are not shown as unknown, and a day without a finished stay says so', async ({
  page,
  request,
}) => {
  const { yard: layout } = structuredClone(demo) as YardDocument;
  const yard = await createViaApi(request, { yard: { ...layout, id: crypto.randomUUID() } });
  const unknown = { occupiedMinutes: 0, unknownMinutes: 60, coverage: 0, averageOccupied: null };
  const now = Date.now();
  await page.route(`**/api/yards/${yard.id}/statistics?**`, (route) =>
    route.fulfill({
      json: {
        status: 'ok',
        day: '2026-01-01',
        timezone: 'Europe/Kyiv',
        meanSessionMinutes: null,
        hours: [-2, -1, 1, 2, 3].map((hours) => ({
          start: new Date(now + hours * 3_600_000).toISOString(),
          localHour: '00:00',
          offsetMinutes: 120,
          durationMinutes: 60,
          yard: unknown,
          spaces: {},
        })),
      },
    }),
  );
  await page.goto(`/yards/${yard.id}/statistics`);
  await expect(
    page.getByRole('list', { name: tr('Погодинні спостереження паркування') }).getByRole('listitem'),
  ).toHaveCount(2);
  await expect(page.getByText(tr('Завершених стоянок ще немає.'))).toBeVisible();
  const day = page.getByLabel(tr('День'));
  await expect(day).toHaveAttribute('max', await day.inputValue());
});
