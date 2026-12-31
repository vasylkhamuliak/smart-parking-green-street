import type { Page } from '@playwright/test';
import demo from '../packages/yard/fixtures/valid/demo.json' with { type: 'json' };
import type { YardDocument } from '../packages/yard/src/model.ts';
import { button, createViaApi, expect, field, test, tr, unique } from './support.ts';

/** The fictional demo yard with its zones and no cars. */
function parkingYard(): YardDocument {
  const { yard } = structuredClone(demo) as YardDocument;
  const house = [
    { x: 6, y: 9.6 },
    { x: 23.5, y: 9.6 },
    { x: 23.5, y: 16 },
    { x: 6, y: 16 },
  ];
  yard.obstacles.push({ id: 'house', kind: 'building', polygon: house });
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
  await sheet.getByRole('button', { name: tr('Інше авто') }).click();
  await sheet.getByLabel(tr('Назва авто, її побачать сусіди')).fill('Синя вигадана');
  await sheet.getByRole('button', { name: tr('Додати авто') }).click();
  await expect(sheet.getByRole('button', { name: 'Синя вигадана' })).toHaveAttribute('aria-pressed', 'true');
  await button(page, 'Я припаркувався').click();
  await expect(sheet).toHaveCount(0);
  await expect(cars(page)).toHaveCount(1);
  await expect(summary(page)).toHaveText(String(total - 1));
  await expect(page.locator('.parking-own')).toContainText('Синя вигадана');

  // A car without details, also reachable with the keyboard.
  await spaces(page).first().press('Enter');
  await sheet.getByRole('button', { name: tr('Невідоме авто') }).click();
  await button(page, 'Я припаркувався').click();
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
  await button(page, 'Поставити вручну').click();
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
  await expect(button(page, 'Поставити вручну')).toBeVisible();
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

test('keyboard placement starts without any marked bays @phone', async ({ page, request }) => {
  const document = parkingYard();
  document.yard.parkingZones = [];
  const yard = await createViaApi(request, document);
  await page.goto('/yards/' + yard.id);
  await button(page, 'Поставити вручну').press('Enter');
  const ghost = plan(page).locator('.ghost');
  await expect(ghost).toBeFocused();
  const before = await ghost.getAttribute('transform');
  await page.keyboard.press('ArrowRight');
  await expect(ghost).not.toHaveAttribute('transform', before!);
});

test('yard switch retries, wraps long names and continues from the cursor @phone', async ({
  page,
  request,
  allowedErrors,
}) => {
  const yard = await createViaApi(request, parkingYard());
  await page.goto('/yards/' + yard.id);
  await expect(summary(page)).toBeVisible();
  allowedErrors.push(/503/);
  let failed = false;
  const name = 'Вигаданий двір товариства співвласників Північно-Західного кварталу біля озера';
  await page.route('**/api/yards{,?*}', (route) => {
    if (!failed) {
      failed = true;
      return route.fulfill({ status: 503, json: {} });
    }
    const more = new URL(route.request().url()).searchParams.get('after') === 'next';
    return route.fulfill({
      json: { items: [{ id: more ? 'second' : 'first', name: more ? 'Сад' : name }], nextAfter: more ? null : 'next' },
    });
  });
  await button(page, 'Двори').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('alert')).toBeVisible();
  await button(page, 'Спробувати ще раз').click();
  await button(page, 'Показати більше дворів').click();
  await expect(dialog.getByRole('link')).toHaveText([name, 'Сад']);
  expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
});

test('car labels survive refusal and fit in the chooser and departure row @phone', async ({
  page,
  request,
  allowedErrors,
}) => {
  allowedErrors.push(/503/);
  const yard = await createViaApi(request, parkingYard());
  await page.goto('/yards/' + yard.id);
  await spaces(page).first().click();
  const dialog = page.getByRole('dialog');
  await button(page, 'Інше авто').click();
  const label = 'ЕлектромобільПівнічноЗахідногоКварталу';
  const input = dialog.getByLabel(tr('Назва авто, її побачать сусіди'));
  await input.fill(label);
  await page.route('**/cars', (route) => route.fulfill({ status: 503, json: {} }), { times: 1 });
  await button(page, 'Додати авто').click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await expect(input).toHaveValue(label);
  await button(page, 'Додати авто').click();
  const car = button(page, label);
  await expect(car).toBeVisible();
  expect(await car.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  await car.click();
  await button(page, 'Я припаркувався').click();
  const mine = page.locator('.parking-own button').first();
  await expect(mine).toContainText(label);
  expect(await mine.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  await mine.click();
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
});

test('manual placement works over visible spaces and cancelling a bay keeps the draft @phone', async ({
  page,
  request,
}) => {
  const yard = await createViaApi(request, parkingYard());
  await page.goto('/yards/' + yard.id);
  await expect(button(page, 'Місця')).toHaveCount(0);
  await button(page, 'Поставити вручну').click();
  const box = (await plan(page).locator('.bay').first().boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(plan(page).locator('.ghost')).toBeVisible();
  await button(page, 'Не зараз').click();
  await expect(spaces(page).first()).toBeVisible();
  await button(page, 'Поставити вручну').press('Enter');
  await spaces(page).first().press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(plan(page).locator('.ghost')).toBeVisible();
});

test('unnamed parked cars have distinct locations and keyboard focus stays screen-sized @phone', async ({
  page,
  request,
}) => {
  const yard = await createViaApi(request, parkingYard());
  await page.goto('/yards/' + yard.id);
  const first = spaces(page).first();
  await first.click();
  await button(page, 'Закрити').click();
  await expect(first).toHaveCSS('outline-style', 'none');
  await first.press('Enter');
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog')).toHaveCount(0);
  await expect(first).toBeFocused();
  await expect(first.locator('rect')).toHaveCSS('vector-effect', 'non-scaling-stroke');
  await expect(first.locator('rect')).toHaveCSS('stroke-width', '2px');
  for (let i = 0; i < 2; i++) {
    await first.press('Enter');
    await page
      .getByRole('dialog')
      .getByRole('button', { name: tr('Я припаркувався') })
      .click();
    await expect(cars(page)).toHaveCount(i + 1);
  }
  const labels = await page.locator('.parking-own span').allTextContents();
  expect(new Set(labels).size).toBe(2);
  await button(page, 'Хто припаркувався').click();
  const listed = page.locator('dialog .mark-list').first().locator('.entry > span:first-child > span');
  await expect(listed).toHaveText(labels);
});

test('account popover follows its button on the wide map and public header @phone', async ({ page, request }) => {
  const yard = await createViaApi(request, parkingYard());
  for (const url of ['/yards/' + yard.id, '/', '/login', '/register']) {
    await page.goto(url);
    const opener = button(page, 'Обліковий запис');
    await opener.click();
    const menu = page.locator('.menu');
    await expect(menu).toBeVisible();
    // The header settles while the page still loads, so both are measured until they agree.
    await expect(async () => {
      const box = (await opener.boundingBox())!;
      const popup = (await menu.boundingBox())!;
      expect(Math.abs(popup.x + popup.width - box.x - box.width)).toBeLessThanOrEqual(8);
      expect(Math.abs(popup.y - box.y - box.height)).toBeLessThanOrEqual(10);
    }).toPass({ timeout: 5000 });
    await page.keyboard.press('Escape');
  }
});

test('a plate and a phone are added, and a neighbour can call @phone', async ({
  page,
  request,
  allowedErrors,
  browser,
  locale,
  baseURL,
}) => {
  allowedErrors.push(/400/);
  const yard = await createViaApi(request, parkingYard());
  await page.goto('/yards/' + yard.id);
  await button(page, 'Мої авто').click();
  const sheet = page.getByRole('dialog', { name: tr('Мої авто') });
  await sheet.getByRole('button', { name: tr('Додати авто') }).click();
  await sheet.getByLabel(tr('Назва авто, її побачать сусіди')).fill('Біла вигадана');
  await sheet.getByText(tr('Номер і розмір')).click();
  await sheet.getByLabel(tr('Номер авто (необов’язково)')).fill('<>');
  await sheet.getByRole('button', { name: tr('Додати авто') }).click();
  await expect(sheet.getByRole('alert')).toHaveText(tr('Номер: до 16 літер, цифр, пробілів і дефісів'));
  await sheet.getByLabel(tr('Номер авто (необов’язково)')).fill('тест 001');
  await sheet.getByRole('button', { name: tr('Додати авто') }).click();
  await expect(sheet.getByText('ТЕСТ 001')).toBeVisible();

  // The number belongs to the account, so an earlier run may have saved one already.
  await sheet.getByRole('button', { name: new RegExp(`${tr('Додати телефон')}|${tr('Змінити телефон')}`) }).click();
  await sheet.getByLabel(tr('Мій телефон (необов’язково)')).fill('+38 000 000 00 00');
  await sheet.getByLabel(tr('Показувати мій номер сусідам цього двору')).check();
  await sheet.getByRole('button', { name: tr('Зберегти телефон') }).click();
  await expect(sheet.getByText(tr('Сусіди бачать'))).toBeVisible();

  // The neighbour joins by invitation and calls from the details of the parked car.
  await button(page, 'Закрити').click();
  await spaces(page).first().click();
  await button(page, 'Біла вигадана').click();
  await button(page, 'Я припаркувався').click();
  await expect(cars(page)).toHaveCount(1);

  // The owner changes the car and the phone switch from the details of the parked car.
  await page.locator('.parked').click();
  const own = page.getByRole('dialog');
  await own.getByRole('button', { name: tr('Змінити мої дані') }).click();
  await own.getByLabel(tr('Назва авто, її побачать сусіди')).fill('Срібна вигадана');
  await own.getByRole('button', { name: tr('Зберегти'), exact: true }).click();
  await expect(own).toContainText('+38 000 000 00 00');
  await expect(page.getByRole('dialog', { name: 'Срібна вигадана' })).toBeVisible();
  await button(page, 'Закрити').click();

  // And renames it back from the list.
  await button(page, 'Мої авто').click();
  await sheet
    .getByRole('button', { name: /Срібна вигадана/ })
    .last()
    .click();
  await sheet.getByLabel(tr('Назва авто, її побачать сусіди')).fill('Біла вигадана');
  await sheet.getByRole('button', { name: tr('Зберегти'), exact: true }).click();
  await expect(sheet.getByRole('button', { name: /Біла вигадана/ }).first()).toBeVisible();
  await button(page, 'Закрити').click();

  const headers = { Origin: new URL(baseURL!).origin };
  const issued = await request.post(`/api/yards/${yard.id}/invitations`, { headers, data: {} });
  const { token } = (await issued.json()) as { token: string };
  const context = await browser.newContext({
    locale: locale!,
    baseURL: baseURL!,
    storageState: { cookies: [], origins: [] },
  });
  const account = {
    name: 'Вигаданий сусід',
    email: `${crypto.randomUUID()}@example.test`,
    password: 'fictional-pass-10',
  };
  const joined = await context.request.post('/api/auth/join', { headers, data: { token, account } });
  expect(`${issued.status()} ${joined.status()} ${await joined.text()}`).toMatch(/^201 201 /);
  const neighbour = await context.newPage();
  await neighbour.goto('/yards/' + yard.id);
  await neighbour.locator('.parked').click();
  const call = neighbour.getByRole('dialog').locator('a.call');
  await expect(call).toHaveAttribute('href', 'tel:+380000000000');
  await expect(neighbour.getByRole('dialog')).toContainText('ТЕСТ 001');
  // The new member has a separate account, so removing the phone cannot affect parallel runs.
  await button(neighbour, 'Закрити').click();
  await button(neighbour, 'Мої авто').click();
  await button(neighbour, 'Додати телефон').click();
  await neighbour.getByLabel(tr('Мій телефон (необов’язково)')).fill('+38 000 000 00 01');
  await button(neighbour, 'Зберегти телефон').click();
  await button(neighbour, 'Змінити телефон').click();
  await button(neighbour, 'Прибрати телефон').click();
  await button(neighbour, 'Зберегти телефон').click();
  await expect(button(neighbour, 'Додати телефон')).toBeVisible();
  await neighbour.reload();
  await button(neighbour, 'Мої авто').click();
  await expect(button(neighbour, 'Додати телефон')).toBeVisible();
  await context.close();
});

test('two taps park the last car and one tap leaves @phone', async ({ page, request, hasTouch }) => {
  const yard = await createViaApi(request, parkingYard());
  await page.goto('/yards/' + yard.id);
  await button(page, 'Мої авто').click();
  for (const label of ['Липа', 'Клен']) {
    await button(page, 'Додати авто').click();
    await field(page, 'Назва авто, її побачать сусіди').fill(label);
    await button(page, 'Додати авто').click();
    await expect(page.getByRole('dialog').getByText(label)).toBeVisible();
  }
  await button(page, 'Закрити').click();
  await spaces(page).first().click();
  const option = page.getByRole('dialog').locator('button[aria-pressed=false]').first();
  const label = await option.innerText();
  await option.click();
  await button(page, 'Я припаркувався').click();
  await button(page, 'Я виїхав').click();
  await expect(cars(page)).toHaveCount(0);
  await page.reload();
  const tap = async (target: ReturnType<typeof button>) => (hasTouch ? target.tap() : target.click());
  await tap(spaces(page).first());
  await expect(button(page, label)).toHaveAttribute('aria-pressed', 'true');
  await tap(button(page, 'Я припаркувався'));
  await expect(cars(page)).toHaveCount(1);
  await expect(page.locator('.parking-own')).toContainText(label);
  await expect(button(page, 'Ще тут')).toBeVisible();
  await tap(button(page, 'Я виїхав'));
  await expect(cars(page)).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('large space buttons work at 320px and a removed car is never proposed @phone', async ({ page, request }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const yard = await createViaApi(request, parkingYard());
  await page.goto('/yards/' + yard.id);
  await summary(page).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toHaveAccessibleName(tr('Вільні місця'));
  const bay = dialog.getByRole('button', { name: tr('місце 1'), exact: true });
  const box = await bay.boundingBox();
  expect(Math.min(box!.height, box!.width)).toBeGreaterThanOrEqual(44);
  await bay.press('Enter');
  await expect(dialog).toHaveCount(1);
  await button(page, 'Інше авто').click();
  const name = field(page, 'Назва авто, її побачать сусіди');
  await expect(name).toBeFocused();
  await name.fill('Клен');
  await button(page, 'Додати авто').click();
  await expect(button(page, 'Я припаркувався')).toBeFocused();
  await button(page, 'Я припаркувався').click();
  await button(page, 'Ще тут').click();
  await expect(dialog).toHaveCount(0);
  await button(page, 'Я виїхав').click();
  await button(page, 'Мої авто').click();
  await dialog.getByRole('button', { name: /Клен/ }).click();
  await button(page, 'Прибрати авто').click();
  await button(page, 'Прибрати авто').click();
  await expect(dialog.getByText('Клен')).toHaveCount(0);
  await expect(dialog.getByText(tr('Додайте авто, щоб сусіди бачили, чиє воно.'))).toBeVisible();
  await button(page, 'Закрити').click();
  await page.reload();
  await spaces(page).first().press('Enter');
  await expect(button(page, 'Невідоме авто')).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog.getByText('Клен')).toHaveCount(0);
});
