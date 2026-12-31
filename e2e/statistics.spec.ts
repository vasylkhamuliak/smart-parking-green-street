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
