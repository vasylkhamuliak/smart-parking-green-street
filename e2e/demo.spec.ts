import { button, expect, field, test, tr } from './support.ts';
import uk from '../apps/web/src/messages/uk.json' with { type: 'json' };

test('the demo is the parking screen, and nothing in it reaches the server @phone', async ({ page }) => {
  const calls: string[] = [];
  page.on('request', (r) => {
    if (r.method() !== 'GET' || new URL(r.url()).pathname.startsWith('/api/yards')) calls.push(r.method() + r.url());
  });
  const title = () => page.getByRole('heading', { name: tr(uk.demo.name) });
  const own = page.locator('.parking-own').filter({ hasText: tr(uk.demo.myCar) });
  await page.goto('/demo');
  await expect(title()).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: tr(uk.status.demo) })).toBeAttached();

  await page.locator('.free-count').click();
  await page.getByRole('dialog').locator('.free-spaces button').first().click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: tr(uk.parking.park), exact: true })
    .click();
  await expect(own).toBeVisible();

  await page.getByRole('link', { name: tr(uk.parking.edit) }).click();
  await expect(page.locator('.yard-name')).toBeVisible();
  const name = field(page, uk.inspector.yardName);
  if (!(await name.isVisible())) await button(page, uk.inspector.boundary).click();
  await name.fill('Двір гостя');
  await name.press('Enter');
  await page.getByRole('link', { name: tr(uk.parking.title) }).click();
  await expect(page.getByRole('heading', { name: 'Двір гостя' })).toBeVisible();
  await expect(own).toBeVisible();

  await own.getByRole('button', { name: tr(uk.parking.leave) }).click();
  await expect(own).toHaveCount(0);
  await page.reload();
  await expect(title()).toBeVisible();
  expect(calls).toEqual([]);
});
