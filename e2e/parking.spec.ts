import type { APIRequestContext, Page, Route } from '@playwright/test';
import demo from '../packages/yard/fixtures/valid/demo.json' with { type: 'json' };
import type { YardDocument } from '../packages/yard/src/model.ts';
import { join, origin, person } from './people.ts';
import { button, createViaApi, expect, field, press, test, tr, unique } from './support.ts';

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
  const heading = async () =>
    Number((await plan(page).locator('.ghost').getAttribute('transform'))!.match(/rotate\((-?[\d.]+)\)/)![1]);
  const start = await heading();
  await button(page, 'Повернути праворуч').click();
  expect((await heading()) - start).toBeCloseTo(90);
  await button(page, 'Трохи ліворуч, на 15°').click();
  expect((await heading()) - start).toBeCloseTo(75);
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
      json: {
        items: [{ id: more ? 'second' : 'first', name: more ? 'Сад' : name, review: 'APPROVED' }],
        nextAfter: more ? null : 'next',
      },
    });
  });
  await button(page, 'Двори').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('alert')).toBeVisible();
  await button(page, 'Спробувати ще раз').click();
  await button(page, 'Показати більше дворів').click();
  await expect(dialog.getByRole('list').getByRole('link')).toHaveText([name, 'Сад']);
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
  // Somebody's car is not the car of the driver, so none is offered to leave.
  await expect(page.locator('.parking-own')).toHaveCount(0);
  await button(page, 'Хто припаркувався').click();
  const listed = page.locator('dialog .mark-list').first().locator('.entry > span:first-child > span');
  await expect(listed).toHaveCount(2);
  expect(new Set(await listed.allTextContents()).size).toBe(2);
});

test('account popover follows its button on the wide map and public header @phone', async ({ page, request }) => {
  const yard = await createViaApi(request, parkingYard());
  // With a query the start page stays: the bare address would lead a signed-in account to its map.
  for (const url of ['/yards/' + yard.id, '/?home', '/login', '/register']) {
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
  await button(page, 'Паркуватися тут').click();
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

/** Saved cars of the signed-in account in a new yard. */
async function addCars(page: Page, ...labels: string[]) {
  await button(page, 'Мої авто').click();
  for (const label of labels) {
    await button(page, 'Додати авто').click();
    await field(page, 'Назва авто, її побачать сусіди').fill(label);
    await button(page, 'Додати авто').click();
    await expect(page.getByRole('dialog').getByText(label)).toBeVisible();
  }
  await button(page, 'Закрити').click();
}
const title = (page: Page) => page.locator('.offer-title');
const own = (page: Page) => page.locator('.parking-own');

test('the first car is named once, then one tap parks and one tap leaves @phone', async ({
  page,
  request,
  hasTouch,
}) => {
  const yard = await createViaApi(request, parkingYard());
  await page.goto('/yards/' + yard.id);
  const tap = async (target: ReturnType<typeof button>) => (hasTouch ? target.tap() : target.click());
  await field(page, 'Назва авто, її побачать сусіди').fill('Липа');
  await button(page, 'Зберегти').click();
  // Without history nothing is guessed: the driver shows the place.
  await expect(title(page)).toHaveText(tr('Де ви стоїте?'));
  await expect(button(page, 'Паркуватися тут')).toHaveCount(0);
  await tap(spaces(page).first());
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(cars(page)).toHaveCount(0);
  await tap(button(page, 'Паркуватися тут'));
  await expect(own(page)).toContainText('Липа');
  await tap(button(page, 'Я виїхав'));
  await expect(cars(page)).toHaveCount(0);

  await page.reload();
  await expect(title(page)).toHaveText(tr('Ваше звичне місце 1'));
  await expect(cars(page)).toHaveCount(0);
  await tap(button(page, 'Паркуватися тут'));
  await expect(cars(page)).toHaveCount(1);
  await tap(button(page, 'Скасувати'));
  await expect(cars(page)).toHaveCount(0);
  // The same place a second time is a new mark, not a repeat of the old one.
  await tap(button(page, 'Паркуватися тут'));
  await expect(cars(page)).toHaveCount(1);
  await tap(button(page, 'Я виїхав'));
  await expect(cars(page)).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('two cars: the last used is offered, the other is one tap away @phone', async ({ page, request }) => {
  const yard = await createViaApi(request, parkingYard());
  await page.goto('/yards/' + yard.id);
  await addCars(page, 'Липа', 'Клен');
  await button(page, 'Клен').click();
  await spaces(page).first().click();
  await button(page, 'Паркуватися тут').click();
  await expect(own(page)).toContainText('Клен');
  // The car used last stands in the yard: the other one is not offered unasked.
  await expect(button(page, 'Паркуватися тут')).toHaveCount(0);
  await button(page, 'Липа').click();
  await spaces(page).first().click();
  await button(page, 'Паркуватися тут').click();
  await expect(own(page)).toHaveCount(2);
});

test('a place taken before the tap is refused, and the nearest one is offered @phone', async ({
  page,
  request,
  allowedErrors,
}) => {
  allowedErrors.push(/409/);
  const yard = await createViaApi(request, parkingYard());
  await page.goto('/yards/' + yard.id);
  await addCars(page, 'Липа');
  await spaces(page).first().click();
  await button(page, 'Паркуватися тут').click();
  await button(page, 'Я виїхав').click();
  await expect(title(page)).toHaveText(tr('Ваше звичне місце 1'));
  const taken = await request.post(`/api/yards/${yard.id}/parking`, {
    headers: { Origin: new URL(test.info().project.use.baseURL!).origin },
    data: { id: crypto.randomUUID(), carId: null, x: 4.25, y: 3, headingDeg: 180 },
  });
  expect(taken.status()).toBe(200);
  await button(page, 'Паркуватися тут').click();
  // The framework announces routes in an alert of its own.
  await expect(page.getByRole('alert').filter({ hasText: tr('Це місце щойно зайняли. Виберіть інше.') })).toBeVisible();
  await expect(title(page)).toHaveText(tr('Найближче вільне: 2'));
  await expect(cars(page)).toHaveCount(1);
  await button(page, 'Паркуватися тут').click();
  await expect(cars(page)).toHaveCount(2);
});

test('with blocked storage the driver taps the place each time @phone', async ({ page, request }) => {
  await page.addInitScript(() => {
    Storage.prototype.getItem = Storage.prototype.setItem = () => {
      throw new Error('blocked');
    };
  });
  const yard = await createViaApi(request, parkingYard());
  await page.goto('/yards/' + yard.id);
  await addCars(page, 'Липа');
  await spaces(page).first().click();
  await button(page, 'Паркуватися тут').click();
  await button(page, 'Я виїхав').click();
  await expect(title(page)).toHaveText(tr('Де ви стоїте?'));
});

test('a damaged, huge or foreign stored place is never offered', async ({ page, request }) => {
  const yard = await createViaApi(request, parkingYard());
  await page.goto('/yards/' + yard.id);
  await addCars(page, 'Липа');
  await spaces(page).first().click();
  await button(page, 'Паркуватися тут').click();
  await button(page, 'Я виїхав').click();
  await expect(title(page)).toHaveText(tr('Ваше звичне місце 1'));
  for (const value of ['{"x":1,', '{"x":1e17,"y":1e17,"headingDeg":0}', '{"x":4.25,"y":3,"headingDeg":725}', '[]']) {
    await page.evaluate(
      ([id, text]) => {
        const key = Object.keys(localStorage).find(
          (name) => name.split(':')[2] === id && name.split(':').length === 4,
        )!;
        localStorage.setItem(key, text!);
      },
      [yard.id, value],
    );
    await page.reload();
    await expect(title(page)).toHaveText(tr('Де ви стоїте?'));
    await expect(button(page, 'Паркуватися тут')).toHaveCount(0);
  }
});

test('a yard without spaces or zones offers where the car stood last @phone', async ({ page, request }) => {
  const document = parkingYard();
  document.yard.parkingZones = [];
  // Open ground in the middle, where a car placed with the keyboard appears.
  document.yard.obstacles = [];
  const yard = await createViaApi(request, document);
  await page.goto('/yards/' + yard.id);
  await addCars(page, 'Липа');
  await button(page, 'Поставити вручну').press('Enter');
  await button(page, 'Паркуватися тут').click();
  await button(page, 'Я виїхав').click();
  await expect(title(page)).toHaveText(tr('Там, де минулого разу'));
  await button(page, 'Паркуватися тут').click();
  await expect(cars(page)).toHaveCount(1);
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
  // The panel changes when the car has left, and a tap meanwhile can land beside its button.
  await expect(button(page, 'Я виїхав')).toHaveCount(0);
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

test('a yard administrator moves a car, and the editor keeps no second set of cars @phone', async ({
  page,
  request,
}) => {
  const document = parkingYard();
  document.snapshot = {
    schemaVersion: 1,
    yardId: document.yard.id,
    vehicles: [{ id: 'plan-car', length: 4.5, width: 1.8 }],
    positions: [{ vehicleId: 'plan-car', center: { x: 4.25, y: 3 }, headingDeg: 180 }],
  };
  const yard = await createViaApi(request, document);
  await page.goto(`/yards/${yard.id}/edit`);
  await expect(page.getByTestId(/^vehicle-/)).toHaveCount(1);

  await page.goto('/yards/' + yard.id);
  await expect(summary(page)).toBeVisible();
  await spaces(page).first().press('Enter');
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('button', { name: tr('Невідоме авто') }).click();
  await button(page, 'Я припаркувався').click();
  await expect(cars(page)).toHaveCount(1);
  const before = await cars(page).getAttribute('transform');

  await cars(page).press('Enter');
  await sheet.getByRole('button', { name: tr('Пересунути') }).click();
  await expect(cars(page)).toHaveCount(0);
  await button(page, 'Повернути праворуч').click();
  await button(page, 'Повернути праворуч').click();
  await page.locator('.ghost').press('ArrowUp');
  await button(page, 'Переставити сюди').click();
  await expect(cars(page)).toHaveCount(1);
  expect(await cars(page).getAttribute('transform')).not.toBe(before);
  await page.reload();
  await expect(cars(page)).toHaveCount(1);
  expect(await cars(page).getAttribute('transform')).not.toBe(before);

  await page.goto(`/yards/${yard.id}/edit`);
  await expect(page.getByTestId('vertex-0')).toBeVisible();
  await expect(page.getByTestId(/^vehicle-/)).toHaveCount(0);

  // A car that leaves while it is being moved ends the move.
  await page.goto('/yards/' + yard.id);
  await cars(page).press('Enter');
  await sheet.getByRole('button', { name: tr('Пересунути') }).click();
  await expect(page.locator('.ghost')).toBeVisible();
  const { marks } = await (await request.get(`/api/yards/${yard.id}/parking`)).json();
  const headers = { Origin: new URL(test.info().project.use.baseURL!).origin };
  const left = await request.post(`/api/yards/${yard.id}/parking/${marks[0].id}/leave`, { headers, data: {} });
  expect(left.status()).toBe(200);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.locator('.ghost')).toHaveCount(0);
  await expect(button(page, 'Переставити сюди')).toHaveCount(0);
});

const startRow = (page: Page) => button(page, 'Розставити авто').click();
const panel = (page: Page) => page.locator('.parking-panel');
const placed = (page: Page, n: number) =>
  expect(panel(page).getByRole('status')).toHaveText(tr(`Поставлено авто: ${n}`));
const tapOn = async (page: Page, selector: string, touch: boolean) => {
  const box = (await plan(page).locator(selector).first().boundingBox())!;
  await press(page, { x: box.x + box.width / 2, y: box.y + box.height / 2 }, touch);
};

test('a yard administrator places twenty cars one after another, one tap each @phone', async ({
  page,
  request,
  hasTouch,
  allowedErrors,
}) => {
  allowedErrors.push(/422/);
  const yard = await createViaApi(request, parkingYard());
  await page.goto('/yards/' + yard.id);
  await button(page, 'Розставити авто').press('Enter');
  await placed(page, 0);
  await expect(panel(page).getByRole('status')).toBeFocused();
  await expect(button(page, 'Скасувати останнє')).toBeDisabled();

  // Twenty cars, far past the three of a resident, with no dialog and nothing to type. The keyboard places too.
  for (let n = 1; n <= 19; n++) {
    await spaces(page).first().click();
    await placed(page, n);
  }
  await spaces(page).first().press('Enter');
  await placed(page, 20);
  await expect(cars(page)).toHaveCount(20);
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await button(page, 'Скасувати останнє').click();
  await placed(page, 19);
  await expect(cars(page)).toHaveCount(19);

  // Off the marked spaces, and the last car is turned.
  await tapOn(page, '.yard-forbidden', hasTouch);
  await placed(page, 20);
  const last = async () => {
    const state = await (await request.get(`/api/yards/${yard.id}/parking`)).json();
    return state.marks.at(-1) as { headingDeg: number };
  };
  const before = (await last()).headingDeg;
  await button(page, 'Трохи праворуч, на 15°').click();
  await expect.poll(async () => (await last()).headingDeg).toBeCloseTo((before + 15) % 360);
  await expect(button(page, 'Скасувати останнє')).toBeEnabled();

  // A refusal is said in place, and the row goes on.
  await tapOn(page, '.yard-obstacle.building', hasTouch);
  await expect(panel(page).getByRole('alert')).toHaveText(tr('Авто тут не вміщається.'));
  await placed(page, 20);
  await spaces(page).first().click();
  await placed(page, 21);
  await expect(panel(page).getByRole('alert')).toHaveCount(0);

  await button(page, 'Готово').click();
  await expect(summary(page)).toBeVisible();
  await expect(button(page, 'Розставити авто')).toBeFocused();
  await page.reload();
  await expect(cars(page)).toHaveCount(21);
  // A new row starts at zero and takes back only its own cars.
  await startRow(page);
  await placed(page, 0);
  await expect(button(page, 'Скасувати останнє')).toBeDisabled();
});

test('a second tap on a place that is being saved stores one car @phone', async ({ page, request }) => {
  const yard = await createViaApi(request, parkingYard());
  await page.goto('/yards/' + yard.id);
  await startRow(page);
  let sent = 0;
  let answer = () => {};
  const held = new Promise<void>((resolve) => (answer = resolve));
  await page.route(`**/api/yards/${yard.id}/parking`, async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    sent++;
    await held;
    await route.continue();
  });
  const space = spaces(page).first();
  await space.click();
  await expect(page.locator('.series-note')).toHaveText(tr('Зберігаємо…'));
  await space.click();
  answer();
  await placed(page, 1);
  await expect(cars(page)).toHaveCount(1);
  expect(sent).toBe(1);
});

interface Stored {
  id: string;
  center: { x: number; y: number };
  headingDeg: number;
}
const storedCars = async (request: APIRequestContext, yardId: string) =>
  ((await (await request.get(`/api/yards/${yardId}/parking`)).json()) as { marks: Stored[] }).marks;

/** Lets the server store a car of the row, and hands its answer to the test: to hold back or to lose. */
async function answers(page: Page, yardId: string, reply: (route: Route, send: number) => Promise<void>) {
  const ids: string[] = [];
  await page.route(`**/api/yards/${yardId}/parking`, async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    ids.push((route.request().postDataJSON() as { id: string }).id);
    await reply(route, ids.length);
  });
  return ids;
}
const held = () => {
  let release = () => {};
  const wait = new Promise<void>((resolve) => (release = resolve));
  return { wait, release };
};

test('the row is ordered by the taps, not by the answers @phone', async ({ page, request }) => {
  const yard = await createViaApi(request, parkingYard());
  await page.goto('/yards/' + yard.id);
  await startRow(page);
  const first = held();
  const ids = await answers(page, yard.id, async (route, send) => {
    const response = await route.fetch();
    if (send === 1) await first.wait;
    await route.fulfill({ response });
  });
  await spaces(page).nth(2).click();
  await expect.poll(async () => (await storedCars(request, yard.id)).length).toBe(1);
  await spaces(page).nth(5).click();
  await expect(cars(page)).toHaveCount(2);
  const late = page.waitForResponse((response) => response.request().method() === 'POST');
  first.release();
  await late;
  await placed(page, 2);

  const [early, last] = [ids[0]!, ids[1]!];
  const headingOf = async (id: string) => (await storedCars(request, yard.id)).find((car) => car.id === id)!.headingDeg;
  const [was, other] = [await headingOf(last), await headingOf(early)];
  await button(page, 'Трохи праворуч, на 15°').click();
  await expect.poll(() => headingOf(last)).toBeCloseTo((was + 15) % 360);
  expect(await headingOf(early)).toBe(other);
  await button(page, 'Скасувати останнє').click();
  await placed(page, 1);
  expect((await storedCars(request, yard.id)).map((car) => car.id)).toEqual([early]);
});

test('an answer that comes after the row has ended adds nothing to the next one @phone', async ({ page, request }) => {
  const yard = await createViaApi(request, parkingYard());
  await page.goto('/yards/' + yard.id);
  await startRow(page);
  const answer = held();
  await answers(page, yard.id, async (route) => {
    const response = await route.fetch();
    await answer.wait;
    await route.fulfill({ response });
  });
  await spaces(page).first().click();
  await expect.poll(async () => (await storedCars(request, yard.id)).length).toBe(1);
  await button(page, 'Готово').click();
  await startRow(page);
  answer.release();
  await expect(cars(page)).toHaveCount(1);
  await expect(page.locator('.series-note')).toHaveText(tr('Торкайтеся місць, де стоять авто.'));
  await placed(page, 0);
  await expect(button(page, 'Скасувати останнє')).toBeDisabled();
});

test('a car whose answer is lost still belongs to the row @phone', async ({ page, request, allowedErrors }) => {
  allowedErrors.push(/ERR_FAILED/);
  const yard = await createViaApi(request, parkingYard());
  await page.goto('/yards/' + yard.id);
  await startRow(page);
  await answers(page, yard.id, async (route) => {
    await route.fetch();
    await route.abort('failed');
  });
  await spaces(page).first().click();
  await expect(cars(page)).toHaveCount(1);
  await placed(page, 1);
  await button(page, 'Скасувати останнє').click();
  await placed(page, 0);
  await expect(cars(page)).toHaveCount(0);
});

test('turning the last car keeps a newer move of another administrator @phone', async ({ page, request }) => {
  const yard = await createViaApi(request, parkingYard());
  await page.goto('/yards/' + yard.id);
  await startRow(page);
  await spaces(page).first().click();
  await placed(page, 1);
  const [car] = await storedCars(request, yard.id);
  const to = { x: car!.center.x + 10, y: car!.center.y, headingDeg: car!.headingDeg };
  const moved = await request.post(`/api/yards/${yard.id}/parking/${car!.id}/move`, { headers: origin(), data: to });
  expect(moved.status()).toBe(200);

  await button(page, 'Трохи праворуч, на 15°').click();
  await expect
    .poll(async () => (await storedCars(request, yard.id))[0]!.headingDeg)
    .toBeCloseTo((to.headingDeg + 15) % 360);
  expect((await storedCars(request, yard.id))[0]!.center).toEqual({ x: to.x, y: to.y });
});

test('in a row, one tap on an old car says that a car stands there now @phone', async ({ page }) => {
  await page.goto('/demo');
  const old = plan(page).locator('.parked.stale');
  await expect(old).not.toHaveCount(0);
  const stale = await old.count();
  const all = await cars(page).count();
  await startRow(page);
  await old.first().click();
  await placed(page, 1);
  await expect(old).toHaveCount(stale - 1);
  await expect(cars(page)).toHaveCount(all);
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // The demo turns it too: the car of the row is the last one drawn.
  const heading = async () =>
    Number((await cars(page).last().getAttribute('transform'))!.match(/rotate\((-?[\d.]+)\)/)![1]);
  const before = await heading();
  await button(page, 'Трохи ліворуч, на 15°').click();
  await expect.poll(async () => ((((await heading()) - before) % 360) + 360) % 360).toBeCloseTo(345);
  await expect(panel(page).getByRole('alert')).toHaveCount(0);
  // A fresh car still opens its details.
  await plan(page).locator('.parked:not(.stale)').first().press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('a resident is not offered to place cars in a row', async ({ page, request, browser, baseURL }) => {
  const yard = await createViaApi(request, parkingYard());
  await page.goto('/yards/' + yard.id);
  await expect(button(page, 'Розставити авто')).toBeVisible();
  const resident = await person(browser, baseURL!);
  await join(request, yard.id, resident);
  const theirs = await resident.context.newPage();
  await theirs.goto('/yards/' + yard.id);
  await expect(button(theirs, 'Поставити вручну')).toBeVisible();
  await expect(button(theirs, 'Розставити авто')).toHaveCount(0);
  await resident.context.close();
});
