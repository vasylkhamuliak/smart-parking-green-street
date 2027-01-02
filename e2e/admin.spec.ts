import { randomUUID } from 'node:crypto';
import type { Browser, BrowserContext, Locator, Page } from '@playwright/test';
import type { AdminUser, StoredYard } from '../packages/shared/src/index.ts';
import { appAdminAccount } from './test-stack.ts';
import { button, createViaApi, expect, field, invented, isEnglish, patiently, stored, test, tr } from './support.ts';

const PASSWORD = 'fictional-person-password';

interface Person {
  name: string;
  email: string;
  context: BrowserContext;
}

/** A new account without any role, signed in to a browser of its own. */
async function person(browser: Browser, baseURL: string, name = 'Людина ' + randomUUID().slice(0, 8)): Promise<Person> {
  const email = `person-${randomUUID().slice(0, 12)}@example.test`;
  const context = await browser.newContext({
    baseURL,
    locale: isEnglish() ? 'en-GB' : 'uk-UA',
    storageState: { cookies: [], origins: [] },
  });
  const headers = { Origin: new URL(baseURL).origin };
  const response = await patiently(() =>
    context.request.post('/api/auth/register', { headers, data: { name, email, password: PASSWORD } }),
  );
  expect(response.status()).toBe(201);
  return { name, email, context };
}

const heading = (page: Page, name: string) => page.getByRole('heading', { level: 2, name, exact: true });
const news = (page: Page, text: string) => page.getByRole('status').filter({ hasText: tr(text) });
const rows = (page: Page) => page.locator('.desk-rows a');
const search = async (page: Page, text: string) => {
  await page.getByRole('searchbox').fill(text);
  await expect(page.getByText(new RegExp(`^(${isEnglish() ? 'Found|Nothing' : 'Знайдено|Нічого'})`))).toBeVisible();
};
/** The record lies over the list on a phone, so the way back is part of the task there. */
const back = async (page: Page, section: string, isMobile: boolean) => {
  if (isMobile) await page.locator('.desk-back').click();
  else await expect(page.getByRole('heading', { level: 1 })).toContainText(tr(section));
};
const inside = async (page: Page, target: Locator) => {
  const box = (await target.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
};
const find = async (page: Page, email: string): Promise<AdminUser> => {
  const response = await page.request.get('/api/admin/users?query=' + encodeURIComponent(email));
  const { items } = (await response.json()) as { items: AdminUser[] };
  expect(items).toHaveLength(1);
  return items[0]!;
};

test('an approval opens the next yard and is taken back, a rejection carries its reason @phone', async ({
  page,
  browser,
  baseURL,
}) => {
  const creator = await person(browser, baseURL!);
  try {
    const older = await createViaApi(creator.context.request, invented('Двір поруч у черзі'));
    const yard = await createViaApi(creator.context.request, invented('Двір на рішення'));
    const name = yard.document.yard.name;
    expect(older.review).toBe('PENDING');
    await page.goto('/admin?id=' + yard.id);
    await expect(heading(page, name)).toBeVisible();
    await expect(page.getByRole('img', { name: tr('План: ' + name) })).toBeVisible();
    await button(page, 'Погодити').click();
    await expect(news(page, 'Погоджено: ' + name)).toBeVisible();
    await expect(heading(page, name)).toHaveCount(0);
    await expect(page).toHaveURL(/\/admin\?id=/);
    expect((await stored(creator.context.request, yard.id)).review).toBe('APPROVED');

    await page.locator('.desk-news').getByRole('button').first().click();
    await expect(news(page, 'Знову на розгляді: ' + name)).toBeVisible();
    await expect(heading(page, name)).toBeVisible();
    expect((await stored(creator.context.request, yard.id)).review).toBe('PENDING');

    await page.locator('.record-actions').getByRole('button').nth(1).click();
    const dialog = page.getByRole('dialog', { name: tr('Відхилити двір') });
    await expect(dialog).toContainText(name);
    await field(page, 'Причина (необов’язково)').fill('Немає в’їзду');
    // A typed reason is not lost by Escape.
    await page.keyboard.press('Escape');
    await button(page, 'Повернутися до редагування').click();
    await expect(field(page, 'Причина (необов’язково)')).toHaveValue('Немає в’їзду');
    await dialog.locator('form button').click();
    await expect(news(page, 'Відхилено: ' + name)).toBeVisible();
    expect(await stored(creator.context.request, yard.id)).toMatchObject({
      review: 'REJECTED',
      reviewNote: 'Немає в’їзду',
    });
    const own = await creator.context.newPage();
    await own.goto('/yards/' + yard.id);
    await expect(own.getByText(tr('Причина: Немає в’їзду'))).toBeVisible();
  } finally {
    await creator.context.close();
  }
});

test('an approval that fails stays with its yard, and the same button repeats it @phone', async ({
  page,
  browser,
  baseURL,
  allowedErrors,
}) => {
  allowedErrors.push(/status of 503/);
  const creator = await person(browser, baseURL!);
  try {
    const yard = await createViaApi(creator.context.request, invented('Двір без зв’язку'));
    await page.goto('/admin?id=' + yard.id);
    await page.route('**/api/admin/yards/' + yard.id, (route) =>
      route.request().method() === 'PUT' ? route.fulfill({ status: 503, body: '{}' }) : route.continue(),
    );
    await button(page, 'Погодити').click();
    await expect(page.locator('.record').getByRole('alert')).toBeVisible();
    await expect(heading(page, yard.document.yard.name)).toBeVisible();
    await page.unroute('**/api/admin/yards/' + yard.id);
    await button(page, 'Погодити').click();
    await expect(news(page, 'Погоджено: ' + yard.document.yard.name)).toBeVisible();
  } finally {
    await creator.context.close();
  }
});

test('a long name keeps the date and the actions of a waiting yard on a narrow screen', async ({
  page,
  browser,
  baseURL,
}) => {
  const creator = await person(browser, baseURL!);
  try {
    const plan = invented('Вигаданий житловий комплекс «Дуже довга назва для перевірки рядка», другий внутрішній');
    const yard = await createViaApi(creator.context.request, plan);
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/admin');
    const row = page.locator(`[data-id="${yard.id}"]`);
    await expect(row).toBeVisible();
    await inside(page, row.locator('.when'));
    await row.click();
    await inside(page, page.locator('.record-actions button').nth(1));
    const wide = await page.evaluate(() =>
      [document.documentElement, ...document.querySelectorAll('.desk-list, .desk-record, .sections .page')]
        .filter((element) => element.scrollWidth > element.clientWidth)
        .map((element) => element.className),
    );
    expect(wide).toEqual([]);
  } finally {
    await creator.context.close();
  }
});

test('yards are found by address, and the list keeps its length after a deletion @phone', async ({
  page,
  request,
  baseURL,
  isMobile,
}) => {
  const street = 'вул. Списку ' + randomUUID().slice(0, 8);
  const headers = { Origin: new URL(baseURL!).origin };
  const create = async (number: number): Promise<StoredYard> => {
    const yard = await createViaApi(request, invented('Двір списку'));
    const place = { address: `${street}, ${number}`, point: null };
    expect((await request.put(`/api/yards/${yard.id}/place`, { headers, data: place })).ok()).toBe(true);
    return yard;
  };
  await Promise.all(Array.from({ length: 27 }, (_, i) => create(i + 1)));

  await page.goto('/admin/yards');
  await expect(page.getByRole('link', { name: tr('Створити двір'), exact: true })).toBeVisible();
  await search(page, street);
  await expect(rows(page)).toHaveCount(25);
  await expect(page).not.toHaveURL(/query|%D0/);
  await button(page, 'Показати більше').click();
  await expect(rows(page)).toHaveCount(27);

  const last = rows(page).last();
  const id = (await last.getAttribute('data-id'))!;
  await last.click();
  await expect(page).toHaveURL('/admin/yards?id=' + id);
  await button(page, 'Видалити двір…').click();
  // The dialog tells apart yards with one name.
  await expect(page.getByRole('dialog')).toContainText(street);
  await button(page, 'Видалити назавжди').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(rows(page)).toHaveCount(26);
  await expect(page.locator(`[data-id="${id}"]`)).toHaveCount(0);
  if (isMobile) await expect(rows(page).last()).toBeInViewport();

  // The place survives a visit to a map.
  await rows(page).first().click();
  const chosen = new URL(page.url()).searchParams.get('id')!;
  await page.getByRole('link', { name: tr('Відкрити мапу'), exact: true }).click();
  await expect(page).toHaveURL('/yards/' + chosen);
  await page.goBack();
  await expect(page).toHaveURL('/admin/yards?id=' + chosen);
  await expect(page.getByRole('searchbox', { includeHidden: true })).toHaveValue(street);
  await expect(rows(page)).toHaveCount(26);
});

test('a failed deletion keeps its dialog, and the same button repeats it @phone', async ({
  page,
  request,
  allowedErrors,
}) => {
  allowedErrors.push(/status of 503/);
  const yard = await createViaApi(request, invented('Двір, що не зникає'));
  const url = '**/api/admin/yards/' + yard.id;
  await page.goto('/admin/yards?id=' + yard.id);
  await button(page, 'Видалити двір…').click();
  await page.route(url, (route) =>
    route.request().method() === 'DELETE' ? route.fulfill({ status: 503, body: '{}' }) : route.continue(),
  );
  await button(page, 'Видалити назавжди').click();
  await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible();
  await page.unroute(url);
  await button(page, 'Видалити назавжди').click();
  await expect(news(page, 'Видалено: ' + yard.document.yard.name)).toBeVisible();
  expect((await request.get('/api/yards/' + yard.id)).status()).toBe(404);
});

test('deletion is the last and the weakest action of a yard', async ({ page, request }) => {
  const yard = await createViaApi(request, invented('Двір з діями'));
  await page.goto('/admin/yards?id=' + yard.id);
  await expect(heading(page, yard.document.yard.name)).toBeVisible();
  const actions = page.locator('.record').locator('a, button');
  await expect(actions.first()).toHaveText(tr('Відкрити мапу'));
  await expect(actions.last()).toHaveText(tr('Видалити двір…'));
  await expect(page.locator('.record .primary')).toHaveCount(1);
  // Every section has a name of its own.
  const names = await page.getByRole('navigation').getByRole('link').allInnerTexts();
  expect(new Set(names).size).toBe(names.length);
  await expect(page.getByRole('link', { name: tr('Двори'), exact: true })).toHaveCount(0);
});

test('a yard without an administrator is found and gets one @phone', async ({
  page,
  browser,
  baseURL,
  request,
  allowedErrors,
}) => {
  // The sign-in that belongs to nobody.
  allowedErrors.push(/status of 404/);
  const resident = await person(browser, baseURL!);
  const yard = await createViaApi(request, invented('Двір без керівника'));
  const name = yard.document.yard.name;
  await resident.context.close();
  await page.goto('/admin/yards?id=' + yard.id);
  await page.locator('.record .people').getByRole('button').click();
  await expect(page.locator('.record')).toContainText(
    tr('Двором ніхто не керує: запити на приєднання нікому прийняти.'),
  );
  await page.goto('/admin/yards?status=NO_ADMIN');
  await search(page, name);
  await expect(rows(page)).toHaveCount(1);
  await rows(page).click();
  await button(page, 'Призначити…').click();
  const login = page.getByRole('dialog').getByRole('textbox');
  await login.fill('nobody@example.test');
  await page.getByRole('dialog').locator('form button').click();
  await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible();
  await login.fill(resident.email);
  await page.getByRole('dialog').locator('form button').click();
  await expect(news(page, 'Двором тепер керує ' + resident.name)).toBeVisible();
  await expect(page.locator('.record .people')).toContainText(resident.email);
});

test('a typed email survives leaving, and a late answer changes only its own account @phone', async ({
  page,
  browser,
  baseURL,
  isMobile,
}) => {
  const group = 'Група ' + randomUUID().slice(0, 8);
  const first = await person(browser, baseURL!, group + ' Анна');
  const second = await person(browser, baseURL!, group + ' Борис');
  await Promise.all([first.context.close(), second.context.close()]);
  const { id } = await find(page, first.email);

  await page.goto('/admin/users');
  await search(page, group);
  await expect(rows(page)).toHaveCount(2);
  await rows(page).first().click();
  await expect(heading(page, first.name)).toBeVisible();
  await field(page, 'Ім’я').fill(group + ' Ганна');

  const leave = () => (isMobile ? page.locator('.desk-back') : rows(page).nth(1)).click();
  await leave();
  await button(page, 'Повернутися до редагування').click();
  await expect(field(page, 'Ім’я')).toHaveValue(group + ' Ганна');

  // The answer waits until another account is open and edited.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/api/admin/users/' + id, async (route) => {
    if (route.request().method() === 'PUT') await held;
    await route.continue();
  });
  await page.locator('.record form button').first().click();
  await leave();
  await button(page, 'Відкинути зміни').click();
  if (isMobile) await rows(page).nth(1).click();
  await expect(heading(page, second.name)).toBeVisible();
  await field(page, 'Ім’я').fill(group + ' Богдан');
  release();
  await expect(news(page, 'Збережено: ' + group + ' Ганна')).toBeVisible();
  await expect(heading(page, second.name)).toBeVisible();
  await expect(field(page, 'Ім’я')).toHaveValue(group + ' Богдан');
  expect((await find(page, first.email)).name).toBe(group + ' Ганна');
});

test('an account keeps an email, and a taken one is explained @phone', async ({
  page,
  browser,
  baseURL,
  allowedErrors,
}) => {
  allowedErrors.push(/status of 409/);
  const someone = await person(browser, baseURL!);
  const other = await person(browser, baseURL!);
  await Promise.all([someone.context.close(), other.context.close()]);
  const user = await find(page, someone.email);
  await page.goto('/admin/users?id=' + user.id);
  const save = page.locator('.record form button').first();
  await field(page, 'Email').fill('');
  await save.click();
  await expect(field(page, 'Email')).toBeFocused();
  await expect(page.locator('.desk-news')).toBeEmpty();
  await field(page, 'Email').fill(other.email);
  await save.click();
  await expect(page.locator('.record').getByRole('alert')).toHaveText(
    tr('Цей email уже належить іншому обліковому запису.'),
  );
  await expect(field(page, 'Email')).toHaveValue(other.email);
  expect((await find(page, someone.email)).email).toBe(someone.email);
});

test('a new password is shown once and opens the account, which is then deleted @phone', async ({
  page,
  browser,
  baseURL,
  isMobile,
}) => {
  const someone = await person(browser, baseURL!);
  const yard = await createViaApi(someone.context.request, invented('Двір людини'));
  const headers = { Origin: new URL(baseURL!).origin };
  try {
    await page.goto('/admin/users');
    await search(page, someone.email);
    await rows(page).click();
    await button(page, 'Новий пароль…').click();
    await button(page, 'Створити пароль').click();
    const password = await page.locator('.new-password').innerText();
    await button(page, 'Готово').click();
    await expect(page.locator('.new-password')).toHaveCount(0);
    expect((await someone.context.request.get('/api/yards')).status()).toBe(401);
    const signIn = (value: string) =>
      patiently(() =>
        someone.context.request.post('/api/auth/sign-in', {
          headers,
          data: { username: someone.email, password: value },
        }),
      );
    expect((await signIn(PASSWORD)).status()).toBe(401);
    expect((await signIn(password)).ok()).toBe(true);

    await button(page, 'Видалити обліковий запис…').click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText(someone.email);
    // The yard that would stay without anybody is named before the deletion.
    await expect(dialog).toContainText(yard.document.yard.name);
    await button(page, 'Видалити назавжди').click();
    await expect(news(page, 'Видалено: ' + someone.name)).toBeVisible();
    await expect(rows(page)).toHaveCount(0);
    await back(page, 'Люди', false);
    if (isMobile) await expect(page.locator('.desk-list')).toBeVisible();
  } finally {
    await someone.context.close();
  }
});

test('a search among all yards does not narrow the queue, and equal names are told apart after a decision @phone', async ({
  page,
  browser,
  baseURL,
  request,
}) => {
  const creator = await person(browser, baseURL!);
  try {
    const plan = invented('Двір-близнюк');
    const yard = await createViaApi(creator.context.request, plan);
    const address = 'вул. Близнюків ' + randomUUID().slice(0, 8);
    const placed = await request.put(`/api/yards/${yard.id}/place`, {
      headers: { Origin: new URL(baseURL!).origin },
      data: { address, point: null },
    });
    expect(placed.ok()).toBe(true);
    await page.goto('/admin/yards');
    await search(page, 'Двір, якого немає');
    await page.getByRole('navigation').getByRole('link').first().click();
    await expect(page).toHaveURL('/admin');
    await page.locator(`[data-id="${yard.id}"]`).click();
    await expect(heading(page, yard.document.yard.name)).toBeVisible();
    await button(page, 'Погодити').click();
    await expect(news(page, 'Погоджено: ' + yard.document.yard.name)).toContainText(address);
    await page.getByRole('navigation').getByRole('link').nth(1).click();
    await expect(page.getByRole('searchbox', { includeHidden: true })).toHaveValue(/./);
  } finally {
    await creator.context.close();
  }
});

test('a late answer of a closed dialog leaves the next one open', async ({ page, browser, baseURL }) => {
  const group = 'Вікна ' + randomUUID().slice(0, 8);
  const first = await person(browser, baseURL!, group + ' Анна');
  const second = await person(browser, baseURL!, group + ' Борис');
  await Promise.all([first.context.close(), second.context.close()]);
  const { id } = await find(page, first.email);
  await page.goto('/admin/users');
  await search(page, group);
  await rows(page).first().click();
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/api/admin/users/' + id, async (route) => {
    if (route.request().method() === 'DELETE') await held;
    await route.continue();
  });
  await button(page, 'Видалити обліковий запис…').click();
  await button(page, 'Видалити назавжди').click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await rows(page).nth(1).click();
  await button(page, 'Видалити обліковий запис…').click();
  await expect(page.getByRole('dialog')).toContainText(second.email);
  release();
  await expect(rows(page)).toHaveCount(1);
  await expect(page.getByRole('dialog')).toContainText(second.email);
});

test('a password on its way keeps its dialog until it is shown @phone', async ({ page, browser, baseURL }) => {
  const someone = await person(browser, baseURL!);
  await someone.context.close();
  const { id } = await find(page, someone.email);
  await page.goto('/admin/users?id=' + id);
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(`**/api/admin/users/${id}/password`, async (route) => {
    await held;
    await route.continue();
  });
  await button(page, 'Новий пароль…').click();
  await button(page, 'Створити пароль').click();
  await expect(button(page, 'Залишити старий')).toBeDisabled();
  // The second Escape in a row closes a dialog in the browser whatever the page says.
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.mouse.click(2, 2);
  await expect(page.getByRole('dialog')).toBeVisible();
  release();
  await expect(page.locator('.new-password')).toHaveText(/^(?:[a-z2-9]{4}-){3}[a-z2-9]{4}$/);
});

test('typing in the record that is open by default stays in its field', async ({ page, browser, baseURL }) => {
  const someone = await person(browser, baseURL!);
  await someone.context.close();
  await page.goto('/admin/users');
  await search(page, someone.email);
  await expect(rows(page)).toHaveCount(1);
  await expect(heading(page, someone.name)).toBeVisible();
  await field(page, 'Ім’я').fill('');
  await field(page, 'Ім’я').pressSequentially('Ганна Вигадана');
  await expect(field(page, 'Ім’я')).toHaveValue('Ганна Вигадана');
  await expect(field(page, 'Ім’я')).toBeFocused();
});

test('a member whose email changed is still the one who is appointed', async ({ page, browser, baseURL, request }) => {
  const member = await person(browser, baseURL!);
  const yard = await createViaApi(request, invented('Двір зі зміною пошти'));
  const headers = { Origin: new URL(baseURL!).origin };
  const invited = await request.post(`/api/yards/${yard.id}/invitations`, { headers, data: {} });
  const { token } = (await invited.json()) as { token: string };
  const join = { headers, data: { token, account: null } };
  expect((await patiently(() => member.context.request.post('/api/auth/join', join))).ok()).toBe(true);
  // A resident reads neither the reason of a rejection nor the way to send the yard again.
  const { id } = await find(page, member.email);
  const decide = (data: object) => request.put('/api/admin/yards/' + yard.id, { headers, data });
  const read = async () =>
    ((await (await request.get('/api/admin/yards/' + yard.id)).json()) as { decidedAt: string | null }).decidedAt;
  await decide({ status: 'PENDING', note: null, from: 'APPROVED', decidedAt: await read() });
  await decide({ status: 'REJECTED', note: 'Службова причина', from: 'PENDING', decidedAt: null });
  const own = await member.context.newPage();
  await own.goto('/yards/' + yard.id);
  await expect(own.locator('.review-note')).toContainText(
    tr('Двір відхилено. Надіслати його ще раз може адміністратор двору.'),
  );
  await expect(own.locator('.review-note')).not.toContainText('Службова причина');
  await expect(own.locator('.review-note button')).toHaveCount(0);
  await member.context.close();

  await page.goto('/admin/yards?id=' + yard.id);
  await button(page, 'Призначити…').click();
  const row = page.getByRole('dialog').locator('li').filter({ hasText: member.email });
  await expect(row).toBeVisible();
  const moved = 'moved-' + member.email;
  const changed = await request.put('/api/admin/users/' + id, { headers, data: { name: member.name, email: moved } });
  expect(changed.ok()).toBe(true);
  const stranger = await browser.newContext({ baseURL: baseURL!, storageState: { cookies: [], origins: [] } });
  const data = { name: 'Інша людина', email: member.email, password: PASSWORD };
  const taken = await patiently(() => stranger.request.post('/api/auth/register', { headers, data }));
  expect(taken.status()).toBe(201);
  await stranger.close();
  await row.getByRole('button').click();
  await expect(page.locator('.record .people')).toContainText(moved);
  await expect(page.locator('.record .people')).not.toContainText('Інша людина');
});

test.describe('without a session', () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  for (const [path, target] of [
    ['/admin/users', '/admin/users'],
    // The former address of the queue.
    ['/admin/requests', '/admin'],
  ] as const) {
    test(`sign-in from ${path} returns there @phone`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL('/login?next=' + encodeURIComponent(target));
      await field(page, 'Email або ім’я користувача').fill(appAdminAccount.username);
      await page.getByLabel(tr('Пароль'), { exact: true }).fill(appAdminAccount.password);
      await button(page, 'Увійти').click();
      await expect(page).toHaveURL(target);
    });
  }
});
