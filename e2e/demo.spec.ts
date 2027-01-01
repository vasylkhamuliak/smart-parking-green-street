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

  // The visitor has a usual place, so one tap parks.
  await button(page, uk.parking.parkNow).click();
  await expect(own).toBeVisible();
  await own.getByRole('button', { name: tr(uk.parking.still) }).click();
  await button(page, uk.parking.cars).click();
  await button(page, uk.parking.addCar).click();
  await field(page, uk.parking.label).fill('Клен');
  await button(page, uk.parking.addCar).click();
  await expect(page.getByRole('dialog').getByText('Клен')).toBeVisible();
  await button(page, uk.app.close).click();

  await page.getByRole('link', { name: tr(uk.parking.edit) }).click();
  await expect(page.locator('.yard-name')).toBeVisible();
  const name = field(page, uk.inspector.yardName);
  if (!(await name.isVisible())) await button(page, uk.inspector.boundary).click();
  await name.fill('Двір гостя');
  await name.press('Enter');
  // The shortcut for saving works also without its button.
  await page.keyboard.press('ControlOrMeta+s');
  await page.getByRole('link', { name: tr(uk.parking.title) }).click();
  await expect(page.getByRole('heading', { name: 'Двір гостя' })).toBeVisible();
  await expect(own).toBeVisible();

  await own.getByRole('button', { name: tr(uk.parking.leave) }).click();
  await expect(own).toHaveCount(0);
  // The visitor is signed in here, and nothing of the demo is kept for the account.
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([]);
  await page.reload();
  await expect(title()).toBeVisible();
  expect(calls).toEqual([]);
});
