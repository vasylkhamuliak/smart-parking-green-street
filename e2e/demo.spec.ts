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
  // The visitor is signed in and has parked in a real yard before.
  const kept = () => page.evaluate(() => [{ ...localStorage }, { ...sessionStorage }]);
  await page.evaluate(() => {
    localStorage.setItem('parking:fictional-account:yard', 'fictional-yard');
    localStorage.setItem('parking:fictional-account:fictional-yard:fictional-car', '{"x":1,"y":2,"headingDeg":0}');
    sessionStorage.setItem('fictional-setting', 'kept');
  });
  await page.reload();
  await expect(title()).toBeVisible();
  const before = await kept();
  expect(before.map((storage) => Object.keys(storage).length)).toEqual([2, 1]);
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
  // Parked again, so that a reload has a mark to forget as well as the plan and the car.
  await button(page, uk.parking.parkNow).click();
  await expect(own).toBeVisible();
  expect(await kept()).toEqual(before);
  await page.reload();
  await expect(title()).toBeVisible();
  await expect(button(page, uk.parking.parkNow)).toBeVisible();
  await expect(own).toHaveCount(0);
  await button(page, uk.parking.cars).click();
  await expect(page.getByRole('dialog').getByText(tr(uk.demo.myCar), { exact: true })).toBeVisible();
  await expect(page.getByRole('dialog').getByText('Клен')).toHaveCount(0);
  expect(await kept()).toEqual(before);
  expect(calls).toEqual([]);
});
