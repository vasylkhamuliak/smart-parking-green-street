import type { Page } from '@playwright/test';
import demo from '../packages/yard/fixtures/valid/demo.json' with { type: 'json' };
import type { YardDocument } from '../packages/yard/src/model.ts';
import { button, createViaApi, expect, field, test, tr, unique } from './support.ts';

/** The fictional demo yard with its zones and no cars. */
function parkingYard(): YardDocument {
  const { yard } = structuredClone(demo) as YardDocument;
  return { yard: { ...yard, id: crypto.randomUUID(), name: unique('Двір для паркування') } };
}
const plan = (page: Page) => page.getByRole('group', { name: tr('План паркування') });
const spaces = (page: Page) => plan(page).locator('.bay.free[role=button]');
const cars = (page: Page) => plan(page).locator('.parked');
const summary = (page: Page) => page.locator('.parking-summary strong');

test('a person parks an own and an unknown car, confirms and leaves @phone', async ({ page, request }) => {
  const yard = await createViaApi(request, parkingYard());
  await page.goto('/yards/' + yard.id);
  await expect(summary(page)).toBeVisible();
  const total = Number(await summary(page).textContent());
  expect(total).toBeGreaterThan(20);

  await spaces(page).first().click();
  const sheet = page.getByRole('dialog', { name: tr('Яке авто?') });
  await sheet.getByRole('button', { name: tr('Додати авто') }).click();
  await sheet.getByLabel(tr('Назва авто, її побачать сусіди')).fill('Синя вигадана');
  await sheet.getByRole('button', { name: tr('Додати авто') }).click();
  await sheet.getByRole('button', { name: 'Синя вигадана' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(cars(page)).toHaveCount(1);
  await expect(summary(page)).toHaveText(String(total - 1));
  await expect(page.locator('.parking-own')).toContainText('Синя вигадана');

  // A car without details, also reachable with the keyboard.
  await spaces(page).first().press('Enter');
  await sheet.getByRole('button', { name: tr('Невідоме авто') }).click();
  await expect(cars(page)).toHaveCount(2);

  await cars(page).first().press('Enter');
  const details = page.getByRole('dialog');
  await details.getByRole('button', { name: tr('Ще тут') }).click();
  await expect(details).toHaveCount(0);
  await cars(page).first().press('Enter');
  await details.getByRole('button', { name: tr('Я виїхав') }).click();
  await expect(cars(page)).toHaveCount(1);
  await page.reload();
  await expect(cars(page)).toHaveCount(1);
});

test('a car can stand anywhere it fits, and not on a building @phone', async ({ page, request, hasTouch }) => {
  const yard = await createViaApi(request, parkingYard());
  await page.goto('/yards/' + yard.id);
  await button(page, 'Я припаркувався').click();
  const tapOn = async (selector: string) => {
    const box = (await plan(page).locator(selector).first().boundingBox())!;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    if (hasTouch) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
  };
  await tapOn('.yard-obstacle.building');
  await expect(button(page, 'Поставити тут')).toBeDisabled();
  // The forbidden zone is free ground: a car can stand there, and the map shows the truth.
  await tapOn('.yard-forbidden');
  await button(page, 'Повернути праворуч').click();
  await button(page, 'Поставити тут').click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: tr('Я припаркувався') })
    .click();
  await expect(cars(page)).toHaveCount(1);
  await expect(button(page, 'Я припаркувався')).toBeVisible();
});

test('a place taken meanwhile is refused, and an old mark is shown as unknown', async ({
  page,
  request,
  allowedErrors,
}) => {
  allowedErrors.push(/409/);
  const yard = await createViaApi(request, parkingYard());
  await page.goto('/yards/' + yard.id);
  await spaces(page).first().click();
  const sheet = page.getByRole('dialog', { name: tr('Яке авто?') });
  const origin = new URL(test.info().project.use.baseURL!).origin;
  // Another request takes the first space while the sheet is open.
  const taken = await request.post(`/api/yards/${yard.id}/parking`, {
    headers: { Origin: origin },
    data: { id: crypto.randomUUID(), carId: null, x: 4.25, y: 3, headingDeg: 180 },
  });
  expect(taken.status()).toBe(200);
  await sheet.getByRole('button', { name: tr('Я припаркувався') }).click();
  await expect(sheet.getByRole('alert')).toHaveText(tr('Це місце щойно зайняли. Виберіть інше.'));
  await expect(cars(page)).toHaveCount(1);
  await page.keyboard.press('Escape');

  // The server clock moves on for this mark only: the answer is changed on the way.
  await page.route(`**/api/yards/${yard.id}/parking`, async (route) => {
    const response = await route.fetch();
    const state = await response.json();
    for (const mark of state.marks) Object.assign(mark, { fresh: false, canConfirm: false });
    await route.fulfill({ response, json: state });
  });
  await page.reload();
  await expect(plan(page).locator('.parked.stale')).toHaveCount(1);
  await expect(plan(page).locator('.bay.unknown')).not.toHaveCount(0);
});

test.describe('with the server unreachable', () => {
  test('the last known state stays on the screen', async ({ page, request, allowedErrors }) => {
    allowedErrors.push(/503/);
    const yard = await createViaApi(request, parkingYard());
    await page.goto('/yards/' + yard.id);
    await expect(summary(page)).toBeVisible();
    await page.route('**/api/yards/*/parking', (route) => route.fulfill({ status: 503, json: {} }));
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(page.locator('.parking-offline')).toBeVisible();
    await expect(summary(page)).toBeVisible();
  });
});

test('an unknown yard is refused without a map', async ({ page, allowedErrors }) => {
  allowedErrors.push(/404/);
  await page.goto('/yards/00000000-0000-4000-8000-000000000000');
  await expect(page.locator('.start [role=alert]')).toHaveText(tr('Такого двору немає або у вас немає доступу.'));
  await expect(field(page, 'Назва двору')).toHaveCount(0);
});

test('the spaces of the plan are shown with their kinds @phone', async ({ page, request }) => {
  const document = parkingYard();
  const place = (id: string, x: number, kind: 'standard' | 'accessible' | 'electric') => ({
    id,
    kind,
    center: { x, y: 3 },
    headingDeg: 180,
    length: 5,
    width: 2.5,
  });
  document.yard.parkingSpaces = [
    place('a', 4.25, 'standard'),
    place('b', 6.75, 'accessible'),
    place('c', 9.25, 'electric'),
  ];
  const yard = await createViaApi(request, document);
  await page.goto('/yards/' + yard.id);
  await expect(summary(page)).toHaveText('3');
  await expect(spaces(page)).toHaveCount(3);
  await expect(plan(page).locator('.bay-kind')).toHaveCount(2);
});
