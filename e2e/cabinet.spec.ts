import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';
import type { StoredYard } from '../packages/shared/src/index.ts';
import type { YardDocument } from '../packages/yard/src/model.ts';
import demo from '../packages/yard/fixtures/valid/demo.json' with { type: 'json' };
import { join, origin, PASSWORD, person, type Person } from './people.ts';
import { appAdminAccount } from './test-stack.ts';
import { button, createViaApi, expect, field, invented, isEnglish, patiently, test, tr, unique } from './support.ts';

const spaceYard = (name = 'Двір кабінету'): YardDocument => {
  const { yard } = structuredClone(demo) as YardDocument;
  return { yard: { ...yard, id: randomUUID(), name: unique(name) } };
};
const at = { x: 4.25, y: 3, headingDeg: 180 };

async function api(who: Person, method: 'post' | 'put', path: string, data: object) {
  const response = await who.context.request[method]('/api/' + path, { headers: origin(), data });
  expect(response.ok(), path).toBe(true);
  return response;
}
/** A car of this person standing in the yard. */
async function park(who: Person, yardId: string, label: string) {
  const added = await api(who, 'post', `yards/${yardId}/cars`, { label, size: 'medium' });
  const { cars } = (await added.json()) as { cars: { id: string }[] };
  await api(who, 'post', `yards/${yardId}/parking`, { id: randomUUID(), carId: cars[0]!.id, ...at });
}
const link = (page: Page, name: string) => page.getByRole('link', { name: tr(name), exact: true });
const sections = (page: Page) => page.getByRole('navigation', { name: tr('Розділи кабінету') });
const news = (page: Page, text: string) => page.getByRole('status').filter({ hasText: text });
const row = (page: Page, text: string) => page.getByRole('listitem').filter({ hasText: text });
const openMenu = async (page: Page) => {
  const menu = page.locator('.menu');
  await button(page, 'Обліковий запис').click();
  await expect(menu).toBeVisible();
  return menu;
};
const fits = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

test('a person without a yard is asked where they park, and finds the way @phone', async ({ browser, baseURL }) => {
  const { context } = await person(browser, baseURL!);
  const page = await context.newPage();
  await page.goto('/open');
  await expect(page).toHaveURL('/yards');
  await expect(page.getByRole('heading', { name: tr('Де ви паркуєтеся?') })).toBeVisible();
  await expect(link(page, 'У мене є запрошення')).toHaveAttribute('href', '/register?invited=1');
  await link(page, 'Знайти двір').click();
  await expect(page).toHaveURL('/yards/find');
  await link(page, 'Створити двір').click();
  await expect(page.getByRole('dialog', { name: tr('Новий двір') })).toBeVisible();

  // The invitation has its field at once.
  await page.goto('/register?invited=1');
  await expect(field(page, 'Посилання-запрошення')).toBeVisible();
  await context.close();
});

test('an installed application without a yard stays in the cabinet @phone', async ({ browser, baseURL }) => {
  const { context } = await person(browser, baseURL!);
  await context.addInitScript(() => {
    Object.defineProperty(History.prototype, 'length', { get: () => 1 });
    const original = window.matchMedia.bind(window);
    window.matchMedia = (query) => original(query.includes('standalone') ? 'all' : query);
  });
  const page = await context.newPage();
  let visits = 0;
  page.on('request', (request) => request.isNavigationRequest() && visits++);
  await page.goto('/open');
  await expect(page.getByRole('heading', { name: tr('Де ви паркуєтеся?') })).toBeVisible();
  await page.waitForLoadState('networkidle');
  await expect(page).toHaveURL('/yards');
  expect(visits).toBe(2);
  await context.close();
});

test('the own yard shows its free spaces and the own car, and is left from the cabinet @phone', async ({
  browser,
  baseURL,
  request,
}) => {
  const yard = await createViaApi(request, spaceYard());
  const { name } = yard.document.yard;
  const resident = await person(browser, baseURL!);
  await join(request, yard.id, resident);
  await park(resident, yard.id, 'Синя вигадана');
  const page = await resident.context.newPage();
  // From the map the cabinet is one tap on the account and one on the section.
  await page.goto('/yards/' + yard.id);
  const menu = await openMenu(page);
  await expect(menu.getByRole('link', { name: tr('Керувати двором') })).toHaveCount(0);
  await link(page, 'Мої двори').click();
  await expect(page).toHaveURL('/yards');
  await expect(page.getByRole('heading', { level: 1, name, exact: true })).toBeVisible();
  const facts = page.locator('.main-yard-facts');
  await expect(facts.locator('.free-total strong')).toHaveText(/^[1-9]\d*$/);
  await expect(facts.locator('.own-mark')).toContainText('Синя вигадана');
  await expect(page.locator('.main-yard .parked.own')).toHaveCount(1);
  expect(await fits(page)).toBe(true);

  await button(page, 'Вийти з двору…').click();
  const dialog = page.getByRole('dialog', { name: tr('Вийти з двору') });
  await expect(dialog).toContainText(name);
  // A dialog is symmetrical: the title in the middle, and actions of one size from edge to edge.
  const box = async (selector: string, nth = 0) => (await dialog.locator(selector).nth(nth).boundingBox())!;
  const middle = ({ x, width }: { x: number; width: number }) => x + width / 2;
  const [cross, body, title, stay, leave] = [
    await box('.dialog-head svg path'),
    await box('.dialog-body'),
    await box('h2'),
    await box('.actions button'),
    await box('.actions button', 1),
  ];
  expect(Math.abs(middle(title) - middle(body))).toBeLessThan(1);
  expect(Math.abs(cross.x + cross.width - leave.x - leave.width)).toBeLessThan(1);
  expect(Math.abs(cross.y + cross.height / 2 - title.y - title.height / 2)).toBeLessThan(1);
  expect(Math.abs(stay.width - leave.width)).toBeLessThan(1);
  expect(Math.abs(stay.height - leave.height)).toBeLessThan(1);
  expect(Math.abs(stay.x - body.x - (body.x + body.width - leave.x - leave.width))).toBeLessThan(1);
  await button(page, 'Залишитися').click();
  await expect(dialog).toHaveCount(0);
  await button(page, 'Вийти з двору…').click();
  await dialog.getByRole('button', { name: tr('Вийти з двору'), exact: true }).click();
  await expect(news(page, name)).toBeVisible();
  await expect(page.getByRole('heading', { name: tr('Де ви паркуєтеся?') })).toBeVisible();
  expect((await resident.context.request.get('/api/yards/' + yard.id)).status()).toBe(404);
  await resident.context.close();
});

test('a new device opens the yard where the own car stands', async ({ browser, baseURL, request }) => {
  const standing = await createViaApi(request, spaceYard('Двір з моїм авто'));
  const later = await createViaApi(request, spaceYard('Двір без авто'));
  const resident = await person(browser, baseURL!);
  await join(request, standing.id, resident);
  await join(request, later.id, resident);
  await park(resident, standing.id, 'Клен');
  const page = await resident.context.newPage();
  await page.goto('/open');
  await expect(page).toHaveURL('/yards/' + standing.id);
  // A yard visited on this device stays the one that opens.
  await page.goto('/yards/' + later.id);
  await expect(button(page, 'Двори')).toHaveText(later.document.yard.name);
  await page.goto('/open');
  await expect(page).toHaveURL('/yards/' + later.id);
  await resident.context.close();
});

test('yards are found while typing, and a request is cancelled from the cabinet @phone', async ({
  browser,
  baseURL,
  request,
}) => {
  const yard = await createViaApi(request, invented('Двір «Пошуковий»'));
  const { name } = yard.document.yard;
  const shown = await request.put(`/api/yards/${yard.id}/search`, {
    headers: origin(),
    data: { listed: true, address: false },
  });
  expect(shown.ok()).toBe(true);
  const guest = await person(browser, baseURL!);
  const page = await guest.context.newPage();
  await page.goto('/yards/find');
  // The answer to the first letters comes after the answer to the whole name, and is dropped.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  let early = 0;
  await page.route('**/api/yards/directory?**', async (route) => {
    if (new URL(route.request().url()).searchParams.get('query') === name) return route.continue();
    early++;
    await held;
    await route.fulfill({ json: { items: [], nextAfter: null } }).catch(() => {});
  });
  const text = page.getByRole('searchbox');
  await text.fill('Дв');
  await expect.poll(() => early).toBe(1);
  await text.fill(name);
  const found = row(page, name);
  await expect(found).toBeVisible();
  release();
  await found.getByRole('button', { name: tr('Приєднатися: ' + name), exact: true }).click();
  await expect(found).toContainText(tr('Запит чекає на рішення'));
  await expect(found).toBeVisible();

  await link(page, 'Мої двори').first().click();
  await expect(page.getByRole('heading', { name: tr('Чекаємо на рішення') })).toBeVisible();
  await row(page, name).getByRole('button').click();
  await expect(news(page, name)).toBeVisible();
  await expect(row(page, name)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: tr('Де ви паркуєтеся?') })).toBeVisible();
  await guest.context.close();
});

test('cars and the phone are kept outside the map, and a typed car survives closing @phone', async ({
  browser,
  baseURL,
  request,
}) => {
  const yard = await createViaApi(request, spaceYard());
  const resident = await person(browser, baseURL!);
  await join(request, yard.id, resident);
  const page = await resident.context.newPage();
  await page.goto('/cars');
  await expect(sections(page).getByRole('link', { name: tr('Мої авто') })).toHaveAttribute('aria-current', 'page');
  const add = button(page, 'Додати авто у двір: ' + yard.document.yard.name);
  await add.click();
  const dialog = page.getByRole('dialog');
  const label = dialog.getByLabel(tr('Назва авто, її побачать сусіди'));
  await label.fill('Зелена вигадана');
  await page.keyboard.press('Escape');
  await expect(button(page, 'Відкинути зміни')).toBeVisible();
  await button(page, 'Повернутися до редагування').click();
  await expect(label).toHaveValue('Зелена вигадана');
  await dialog.getByRole('button', { name: tr('Додати авто') }).click();
  await expect(dialog).toHaveCount(0);
  await expect(row(page, 'Зелена вигадана')).toBeVisible();

  // The field says who sees the number, before it is saved.
  const promise = tr(
    'Номер бачать адміністратор двору й адміністратор застосунку. Сусіди бачать його лише з вашого дозволу.',
  );
  await button(page, 'Додати телефон').click();
  await expect(dialog.getByText(promise)).toBeVisible();
  await dialog.getByRole('textbox').fill('немає');
  await button(page, 'Зберегти телефон').click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await dialog.getByRole('textbox').fill('+380 00 000 00 07');
  await button(page, 'Зберегти телефон').click();
  await expect(dialog).toHaveCount(0);
  const consent = page.getByRole('checkbox');
  await expect(consent).not.toBeChecked();
  await consent.check();
  // The box waits for the answer of the server.
  await expect(consent).toBeEnabled();
  await page.reload();
  await expect(consent).toBeChecked();
  expect(await fits(page)).toBe(true);
  await resident.context.close();
});

/** Holds the answers to one kind of request until `release`. */
async function hold(page: Page, url: string, method: string) {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  let waiting = 0;
  await page.route(url, async (route) => {
    if (route.request().method() !== method) return route.continue();
    waiting++;
    await held;
    await route.continue();
  });
  return { release, arrived: () => expect.poll(() => waiting).toBe(1) };
}

test('a late answer leaves the next dialog and newer typing alone', async ({ browser, baseURL, request }) => {
  const yard = await createViaApi(request, spaceYard());
  const resident = await person(browser, baseURL!);
  await join(request, yard.id, resident);
  const page = await resident.context.newPage();
  await page.goto('/cars');
  const add = button(page, 'Додати авто у двір: ' + yard.document.yard.name);
  const dialog = page.getByRole('dialog');
  const label = dialog.getByLabel(tr('Назва авто, її побачать сусіди'));
  const adding = await hold(page, '**/api/yards/*/cars', 'POST');
  await add.click();
  await label.fill('Перша вигадана');
  await dialog.getByRole('button', { name: tr('Додати авто') }).click();
  await adding.arrived();
  await dialog.locator('.buttons .outline-btn').click();
  await add.click();
  await label.fill('Друга вигадана');
  adding.release();
  await expect(page.getByText('Перша вигадана')).toBeAttached();
  await expect(label).toHaveValue('Друга вигадана');

  await page.goto('/profile');
  const saving = await hold(page, '**/api/account/profile', 'PUT');
  const name = field(page, 'Ім’я');
  await name.fill('Коротке');
  await button(page, 'Зберегти зміни').click();
  await saving.arrived();
  await name.fill('Коротке й довше');
  saving.release();
  await expect(news(page, tr('Профіль збережено.'))).toBeVisible();
  await expect(name).toHaveValue('Коротке й довше');
  await expect(button(page, 'Зберегти зміни')).toBeEnabled();
  await resident.context.close();
});

test('a refused change of the consent shows what is really stored', async ({ browser, baseURL, request }) => {
  const yard = await createViaApi(request, spaceYard());
  const resident = await person(browser, baseURL!);
  await join(request, yard.id, resident);
  await api(resident, 'put', 'account/phone', { phone: '+380 00 000 00 08' });
  const page = await resident.context.newPage();
  await page.goto('/cars');
  const consent = page.getByRole('checkbox');
  await consent.check();
  await expect(consent).toBeEnabled();
  // Nothing is read again, so only the page itself knows the last confirmed choice.
  await page.route('**/api/account/cars', (route) => route.abort());
  await page.route('**/api/account/yards/*/share', (route) => route.abort());
  await consent.click();
  await expect(page.getByRole('alert').first()).toBeVisible();
  await expect(consent).toBeEnabled();
  await expect(consent).toBeChecked();
  await resident.context.close();
});

test('requests that did not load are named, and load again', async ({ browser, baseURL }) => {
  const owner = await person(browser, baseURL!);
  const created = await api(owner, 'post', 'yards', { document: spaceYard() });
  const yard = (await created.json()) as StoredYard;
  const page = await owner.context.newPage();
  let broken = true;
  await page.route('**/join-requests*', (route) => (broken ? route.abort() : route.continue()));
  await page.goto(`/yards/${yard.id}/manage`);
  const alert = page.getByRole('alert').filter({ hasText: tr('Не вдалося завантажити запити на приєднання.') });
  await expect(alert).toBeVisible();
  broken = false;
  await button(page, 'Спробувати ще раз').click();
  await expect(alert).toHaveCount(0);
  await owner.context.close();
});

test('a person changes the own name, email and password, and deletes the account @phone', async ({
  browser,
  baseURL,
}) => {
  const owner = await person(browser, baseURL!);
  const document = invented('Двір без наступника');
  const created = await api(owner, 'post', 'yards', { document });
  const page = await owner.context.newPage();
  await page.goto('/profile');
  const save = button(page, 'Зберегти зміни');
  await expect(save).toBeDisabled();
  await field(page, 'Ім’я').fill('Нова Людина');
  await save.click();
  await expect(news(page, tr('Профіль збережено.'))).toBeVisible();

  // An email signs in, so it moves only with the password, and a wrong one is named.
  const email = `moved-${randomUUID().slice(0, 12)}@example.test`;
  await field(page, 'Email').fill(email);
  const current = page.getByLabel(tr('Поточний пароль'), { exact: true });
  await current.fill('fictional-wrong-password');
  await save.click();
  await expect(page.getByRole('alert').filter({ hasText: tr('Поточний пароль неправильний.') })).toBeVisible();
  await current.fill(PASSWORD);
  await save.click();
  await expect(news(page, tr('Профіль збережено.'))).toBeVisible();

  const dialog = page.getByRole('dialog');
  const next = 'fictional-next-password';
  await button(page, 'Змінити пароль').click();
  await dialog.getByLabel(tr('Поточний пароль'), { exact: true }).fill(PASSWORD);
  await dialog.getByLabel(tr('Новий пароль'), { exact: true }).fill(next);
  await dialog.getByLabel(tr('Новий пароль ще раз'), { exact: true }).fill(next + 'x');
  await dialog.getByRole('button', { name: tr('Змінити пароль'), exact: true }).click();
  await expect(dialog.getByRole('alert')).toHaveText(tr('Паролі не збігаються.'));
  await dialog.getByLabel(tr('Новий пароль ще раз'), { exact: true }).fill(next);
  await dialog.getByRole('button', { name: tr('Змінити пароль'), exact: true }).click();
  await expect(dialog).toHaveCount(0);

  await button(page, 'Видалити мій обліковий запис…').click();
  await expect(dialog).toContainText(document.yard.name);
  await dialog.getByLabel(tr('Пароль'), { exact: true }).fill(next);
  await button(page, 'Видалити назавжди').click();
  await expect(page).toHaveURL('/');
  const account = (await (await owner.context.request.get('/api/auth/account')).json()) as { account: unknown };
  expect(account.account).toBeNull();
  // The yard itself stays for the other people.
  expect(created.status()).toBe(201);
  await owner.context.close();
});

test('an administrator sees the phones of members and removes a resident @phone', async ({
  browser,
  baseURL,
  request,
}) => {
  const owner = await person(browser, baseURL!);
  const created = await createViaApi(request, spaceYard());
  const appointed = await request.get('/api/admin/users?query=' + encodeURIComponent(owner.email));
  const { items } = (await appointed.json()) as { items: { id: string }[] };
  await join(request, created.id, owner);
  const promoted = await request.post(`/api/admin/yards/${created.id}/admins`, {
    headers: origin(),
    data: { userId: items[0]!.id },
  });
  expect(promoted.ok()).toBe(true);
  const resident = await person(browser, baseURL!);
  await join(request, created.id, resident);
  await api(resident, 'put', 'account/phone', { phone: '+380 00 000 00 09' });
  const waiting = await person(browser, baseURL!);
  const listed = await api(owner, 'put', `yards/${created.id}/search`, { listed: true, address: false });
  expect(listed.ok()).toBe(true);
  await api(waiting, 'post', `yards/${created.id}/join-requests`, {});

  const page = await owner.context.newPage();
  await page.goto('/yards/' + created.id);
  await page.getByRole('link', { name: isEnglish() ? 'Requests to join: 1' : 'Запити на приєднання: 1' }).click();
  await expect(page).toHaveURL(`/yards/${created.id}/manage`);
  await expect(page.getByRole('heading', { level: 1, name: created.document.yard.name })).toBeVisible();
  await button(page, 'Прийняти: ' + waiting.name).click();
  await expect(news(page, waiting.name)).toBeVisible();
  // The two lists are read again one by one, so for a moment the person can be in both.
  await expect(row(page, waiting.name).getByRole('button')).toHaveText([tr('Прибрати…')]);
  await expect(page.getByRole('navigation').locator('b')).toHaveCount(0);

  const member = row(page, resident.name);
  await expect(member.getByRole('link', { name: '+380 00 000 00 09' })).toHaveAttribute('href', 'tel:+380000000009');
  // Another administrator is never removed from here.
  await expect(row(page, owner.name).getByRole('button')).toHaveCount(0);
  await member.getByRole('button').click();
  const dialog = page.getByRole('dialog', { name: tr('Прибрати з двору') });
  await expect(dialog).toContainText(resident.email);
  await button(page, 'Прибрати').click();
  await expect(dialog).toHaveCount(0);
  await expect(member).toHaveCount(0);
  expect(await fits(page)).toBe(true);
  expect((await resident.context.request.get('/api/yards/' + created.id)).status()).toBe(404);

  // A resident has no such page.
  const guest = await waiting.context.newPage();
  await guest.goto(`/yards/${created.id}/manage`);
  await expect(guest.getByText(tr('Ця сторінка доступна лише адміністратору двору.'))).toBeVisible();
  for (const { context } of [owner, resident, waiting]) await context.close();
});

test('only Got it ends the notice about a phone saved earlier @phone', async ({ browser, baseURL, request }) => {
  const yard = await createViaApi(request, spaceYard());
  const resident = await person(browser, baseURL!);
  await join(request, yard.id, resident);
  // As a page of the previous version saves it.
  await api(resident, 'put', `yards/${yard.id}/contact`, { phone: '+380 00 000 00 06', share: false });
  const page = await resident.context.newPage();
  const dialog = page.getByRole('dialog', { name: tr('Хто бачить ваш телефон') });
  await page.goto('/yards/' + yard.id);
  await expect(dialog).toBeVisible();
  expect(await fits(page)).toBe(true);

  // The way to change the number agrees to nothing, and the page it leads to is not covered again.
  await link(page, 'Змінити номер').click();
  await expect(page).toHaveURL('/cars');
  await expect(button(page, 'Змінити телефон')).toBeVisible();
  await expect(dialog).toHaveCount(0);

  await page.reload();
  await expect(dialog).toBeVisible();
  const stored = page.waitForResponse('**/api/account/phone-notice');
  await button(page, 'Зрозуміло').click();
  expect((await stored).status()).toBe(204);
  await expect(dialog).toHaveCount(0);
  await page.reload();
  await expect(button(page, 'Змінити телефон')).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await resident.context.close();
});

test('the account menu is the same on the map, in the editor and in the cabinet @phone', async ({
  browser,
  baseURL,
}) => {
  const owner = await person(browser, baseURL!);
  const created = await api(owner, 'post', 'yards', { document: spaceYard() });
  const yard = (await created.json()) as StoredYard;
  const page = await owner.context.newPage();
  const entries: string[][] = [];
  for (const path of ['', '/edit', '/manage', '/statistics']) {
    await page.goto(`/yards/${yard.id}${path}`);
    if (path === '/edit') await expect(page.getByTestId('vertex-0')).toBeVisible();
    const menu = await openMenu(page);
    await expect(menu.getByRole('link', { name: tr('Керувати двором') })).toContainText(yard.document.yard.name);
    entries.push(await menu.locator('a, button').allTextContents());
  }
  for (const other of entries) expect(other).toEqual(entries[0]);
  await owner.context.close();
});

test('an unsaved plan is not lost by a link of the menu', async ({ page, request }) => {
  const yard = await createViaApi(request, invented('Незбережений двір'));
  await page.goto(`/yards/${yard.id}/edit`);
  await expect(page.getByTestId('vertex-0')).toBeVisible();
  const name = field(page, 'Назва двору');
  if (!(await name.isVisible())) await button(page, 'Контур двору').click();
  await name.fill('Змінена назва');
  await name.press('Enter');
  let questions = 0;
  page.once('dialog', (question) => {
    questions++;
    void question.dismiss();
  });
  await openMenu(page);
  await link(page, 'Профіль').click();
  expect(questions).toBe(1);
  await expect(page).toHaveURL(`/yards/${yard.id}/edit`);
  await expect(button(page, 'Двори')).toHaveText('Змінена назва');
});

test('an application administrator manages a yard of others', async ({ browser, baseURL, request }) => {
  const yard = await createViaApi(request, spaceYard());
  const context = await browser.newContext({
    baseURL: baseURL!,
    ...(isEnglish() && { locale: 'en-GB' }),
    storageState: { cookies: [], origins: [] },
  });
  const signedIn = await patiently(() =>
    context.request.post('/api/auth/sign-in', { headers: origin(), data: appAdminAccount }),
  );
  expect(signedIn.ok()).toBe(true);
  const manager = await context.newPage();
  await manager.goto(`/yards/${yard.id}/manage`);
  await expect(manager.getByRole('heading', { level: 1, name: yard.document.yard.name })).toBeVisible();
  await expect(manager.locator('.people li')).toHaveCount(1);
  await context.close();
});

test.describe('invitation links', () => {
  test.use({ allowedErrors: [/404 \(Not Found\)|ERR_FAILED/] });

  test('the working links of a yard are listed, and a revoked one lets nobody in @phone', async ({
    page,
    browser,
    baseURL,
    request,
  }) => {
    const yard = await createViaApi(request, spaceYard());
    const working = (count: number) =>
      page.getByRole('heading', { name: tr('Діючі посилання: ' + count), exact: true });
    const revoke = page.getByRole('button', {
      name: isEnglish() ? /^Revoke the link created/ : /^Відкликати посилання, /,
    });
    const shown = field(page, 'Посилання-запрошення (діє 24 години)');
    const dialog = page.getByRole('dialog', { name: tr('Відкликати посилання?') });

    await page.goto(`/yards/${yard.id}/manage/invitations`);
    await button(page, 'Створити посилання').click();
    await expect(working(1)).toBeVisible();
    const first = (await shown.inputValue()).split('#invite=')[1]!;
    await button(page, 'Створити ще одне').click();
    await expect(working(2)).toBeVisible();
    const mine = row(page, tr('Це посилання показано вище'));
    await expect(mine).toHaveCount(1);
    const box = (await revoke.first().boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(await fits(page)).toBe(true);

    // Keeping changes nothing. Revoking the link above takes it off the page with its actions.
    await mine.getByRole('button').click();
    await button(page, 'Залишити').click();
    await expect(working(2)).toBeVisible();
    await mine.getByRole('button').click();
    await dialog.getByRole('button', { name: tr('Відкликати'), exact: true }).click();
    await expect(news(page, tr('Посилання відкликано.'))).toBeVisible();
    await expect(working(1)).toBeVisible();
    await expect(shown).toHaveCount(0);

    // The other link is used while its question is open.
    await revoke.click();
    const guest = await person(browser, baseURL!);
    await api(guest, 'post', 'auth/join', { token: first, account: null });
    await dialog.getByRole('button', { name: tr('Відкликати'), exact: true }).click();
    await expect(dialog.getByRole('alert')).toContainText(
      tr('Це посилання вже використали, відкликали, або його строк минув.'),
    );
    await button(page, 'Залишити').click();
    await expect(revoke).toHaveCount(0);
    await guest.context.close();
  });

  test('a link that a guest used leaves the page, and two links differ in their rows', async ({
    page,
    browser,
    baseURL,
    request,
  }) => {
    const yard = await createViaApi(request, spaceYard());
    const dialog = page.getByRole('dialog', { name: tr('Відкликати посилання?') });
    const shown = field(page, 'Посилання-запрошення (діє 24 години)');
    await page.goto(`/yards/${yard.id}/manage/invitations`);
    await button(page, 'Створити посилання').click();
    await expect(page.getByRole('heading', { name: tr('Діючі посилання: 1') })).toBeVisible();
    const token = (await shown.inputValue()).split('#invite=')[1]!;
    await page.waitForTimeout(1100); // Another second, as for a person.
    await button(page, 'Створити ще одне').click();
    await expect(page.getByRole('heading', { name: tr('Діючі посилання: 2') })).toBeVisible();
    const names = await page.locator('.people .text-btn').evaluateAll((all) => all.map((one) => one.ariaLabel));
    expect(new Set(names).size).toBe(2);

    // Revoked, but the list cannot be read again: the row goes all the same.
    let broken = false;
    await page.route('**/api/yards/*/invitations', (route) => (broken ? route.abort() : route.continue()));
    broken = true;
    await row(page, tr('Це посилання показано вище')).getByRole('button').click();
    await dialog.getByRole('button', { name: tr('Відкликати'), exact: true }).click();
    await expect(page.getByRole('heading', { name: tr('Діючі посилання: 1') })).toBeVisible();
    await expect(shown).toHaveCount(0);
    broken = false;
    await button(page, 'Спробувати ще раз').click();

    // A new link is shown, and a guest uses it before it is revoked.
    await button(page, 'Створити посилання').click();
    await expect(shown).toBeVisible();
    const used = (await shown.inputValue()).split('#invite=')[1]!;
    expect(used).not.toBe(token);
    const guest = await person(browser, baseURL!);
    await api(guest, 'post', 'auth/join', { token: used, account: null });
    await row(page, tr('Це посилання показано вище')).getByRole('button').click();
    await dialog.getByRole('button', { name: tr('Відкликати'), exact: true }).click();
    await expect(dialog.getByRole('alert')).toBeVisible();
    await expect(shown).toHaveCount(0);
    await guest.context.close();
  });

  test('a copy that finishes late belongs to its own link, and a broken answer shows no old link', async ({
    page,
    request,
  }) => {
    const yard = await createViaApi(request, spaceYard());
    await page.addInitScript(() => {
      const waiting: (() => void)[] = [];
      Object.assign(window, { allowCopy: () => waiting.forEach((allow) => allow()) });
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: () => new Promise<void>((allow) => waiting.push(allow)) },
      });
    });
    const shown = field(page, 'Посилання-запрошення (діє 24 години)');
    await page.goto(`/yards/${yard.id}/manage/invitations`);
    await button(page, 'Створити посилання').click();
    const first = await shown.inputValue();
    await button(page, 'Скопіювати посилання').click();
    await button(page, 'Створити ще одне').click();
    await expect(shown).not.toHaveValue(first);
    await page.evaluate(() => (window as unknown as { allowCopy: () => void }).allowCopy());
    await expect(button(page, 'Скопіювати посилання')).toBeVisible();
    await expect(button(page, 'Посилання скопійовано')).toHaveCount(0);

    await page.route('**/api/yards/*/invitations', (route) =>
      route.request().method() === 'POST' ? route.fulfill({ status: 201, body: '{"tok' }) : route.continue(),
    );
    await button(page, 'Створити ще одне').click();
    await expect(page.getByRole('alert').first()).toBeVisible();
    await expect(shown).toHaveCount(0);
  });

  test('a list of links that did not load is named, and a link is still created', async ({ page, request }) => {
    const yard = await createViaApi(request, spaceYard());
    let broken = true;
    await page.route('**/invitations', (route) =>
      broken && route.request().method() === 'GET' && route.request().url().includes('/api/')
        ? route.abort()
        : route.continue(),
    );
    await page.goto(`/yards/${yard.id}/manage/invitations`);
    const alert = page.getByRole('alert').filter({ hasText: tr('Не вдалося завантажити діючі посилання.') });
    await expect(alert).toBeVisible();
    // The list is read again after the creation, and fails again before it is repaired.
    const readAgain = page.waitForEvent('requestfailed');
    await button(page, 'Створити посилання').click();
    await expect(field(page, 'Посилання-запрошення (діє 24 години)')).toHaveValue(/#invite=/);
    await readAgain;
    await expect(alert).toBeVisible();
    broken = false;
    await button(page, 'Спробувати ще раз').click();
    await expect(page.getByRole('heading', { name: tr('Діючі посилання: 1') })).toBeVisible();
    await expect(alert).toHaveCount(0);
  });
});

test('the content stands under its menu on every page of the cabinet, and links are easy to touch @phone', async ({
  browser,
  baseURL,
}) => {
  const owner = await person(browser, baseURL!);
  const page = await owner.context.newPage();
  await page.goto('/yards');
  await expect(page.getByRole('heading', { name: tr('Де ви паркуєтеся?') })).toBeVisible();
  const inText = page.locator('.first-visit a:not(.public-action)');
  await expect(inText).toHaveCount(2);
  for (const target of await inText.all()) {
    expect((await target.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  const created = await api(owner, 'post', 'yards', { document: spaceYard() });
  const { id } = (await created.json()) as StoredYard;
  const manage = `/yards/${id}/manage`;
  const edges = new Set<string>();
  for (const path of ['/yards', '/cars', '/profile', manage, manage + '/invitations', `/yards/${id}/statistics`]) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const [menu, content] = await page.evaluate(() =>
      ['.sections .page', '.cabinet'].map((selector) => {
        const box = document.querySelector(selector)!.getBoundingClientRect();
        return [Math.round(box.left), Math.round(box.right)].join();
      }),
    );
    expect(content, path).toBe(menu);
    // The widest block of the page reaches both edges of the content.
    const inner = await page.locator('.cabinet').evaluate((cabinet) => {
      const style = getComputedStyle(cabinet);
      const box = cabinet.getBoundingClientRect();
      const child = [...cabinet.children]
        .find((item) => item.getBoundingClientRect().width > 0)!
        .getBoundingClientRect();
      return [
        child.left - box.left - parseFloat(style.paddingLeft),
        box.right - child.right - parseFloat(style.paddingRight),
      ];
    });
    for (const gap of inner) expect(Math.abs(gap), path).toBeLessThanOrEqual(1);
    edges.add(menu!);
  }
  expect(edges.size).toBe(1);
  await owner.context.close();
});
