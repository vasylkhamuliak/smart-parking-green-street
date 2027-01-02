import type { Page } from '@playwright/test';
import { button, createViaApi, expect, field, invented, open, save, test, tr } from './support.ts';
import { appAdminAccount } from './test-stack.ts';

async function fillRegistration(page: Page, name: string, email: string, password: string) {
  await field(page, 'Ім’я').fill(name);
  await field(page, 'Email').fill(email);
  await page.getByLabel(tr('Пароль'), { exact: true }).fill(password);
  await page.getByLabel(tr('Пароль ще раз'), { exact: true }).fill(password);
}

test('an invitation link opens a private yard and sign-out returns to the localized form @phone', async ({
  page,
  request,
  browser,
  baseURL,
  viewport,
  locale,
  isMobile,
  hasTouch,
}) => {
  const yard = await createViaApi(request, invented('Вигаданий двір'));
  await open(page, yard);
  await button(page, 'Обліковий запис').click();
  await button(page, 'Створити запрошення').click();
  const link = field(page, 'Посилання-запрошення (діє 24 години)');
  await expect(link).toHaveValue(/#invite=/);
  const context = await browser.newContext({
    baseURL: baseURL!,
    viewport,
    locale: locale!,
    isMobile,
    hasTouch,
    colorScheme: 'dark',
    storageState: { cookies: [], origins: [] },
  });
  try {
    const guest = await context.newPage();
    await guest.goto('/register');
    await expect(button(guest, 'Створити обліковий запис')).toBeVisible();
    await guest.goto(await link.inputValue());
    await expect(guest.getByRole('heading', { name: tr('Зареєструватися') })).toBeVisible();
    const email = 'fiction-' + crypto.randomUUID().slice(0, 8) + '@example.test';
    await fillRegistration(guest, 'Вигаданий Мешканець', email, 'fictional-resident-password');
    await button(guest, 'Створити обліковий запис і приєднатися').click();
    await expect(guest).toHaveURL('/yards/' + yard.id);
    await expect(button(guest, 'Двори')).toHaveText(yard.document.yard.name);
    // A resident gets the map and no way to edit the plan.
    await expect(guest.getByRole('link', { name: tr('Редагувати план') })).toHaveCount(0);
    await button(guest, 'Обліковий запис').click();
    await button(guest, 'Вийти').click();
    await expect(guest).toHaveURL('/');
    await guest
      .locator('header')
      .getByRole('link', { name: tr('Увійти'), exact: true })
      .click();
    await expect(guest).toHaveURL('/login');
    await field(guest, 'Email або ім’я користувача').fill(email);
    await guest.getByLabel(tr('Пароль'), { exact: true }).fill('fictional-resident-password');
    await button(guest, 'Увійти').click();
    await expect(guest).toHaveURL('/yards/' + yard.id);
  } finally {
    await context.close();
  }
});

test('object picker rows have distinct previews inside the dialog @phone', async ({ page, request }) => {
  const yard = await createViaApi(request, invented('Двір із піктограмами'));
  await open(page, yard);
  await button(page, 'Проїзди').click();
  const dialog = page.getByRole('dialog', { name: tr('Проїзди') });
  const previews = dialog.getByRole('button').locator('svg.tool-preview path');
  await expect(previews).toHaveCount(3);
  expect(new Set(await previews.evaluateAll((paths) => paths.map((path) => path.getAttribute('d')))).size).toBe(3);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

test('a yard turned on for the search is found, and its administrator accepts a person @phone', async ({
  page,
  request,
  browser,
  baseURL,
  viewport,
  locale,
  isMobile,
  hasTouch,
}) => {
  const yard = await createViaApi(request, invented('Двір у пошуку'));
  const name = yard.document.yard.name;
  await page.goto(`/yards/${yard.id}/edit`);
  // The menu of the editor replaces the one shown while the yard loads.
  await expect(page.getByTestId('vertex-0')).toBeVisible();
  await button(page, 'Обліковий запис').click();
  await button(page, 'Пошук двору').click();
  const listed = page.getByRole('checkbox', { name: tr('Показувати двір у пошуку') });
  await expect(page.getByRole('checkbox', { name: tr('Показувати в пошуку адресу') })).toBeDisabled();
  await listed.check();
  await button(page, 'Зберегти').last().click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  const context = await browser.newContext({
    baseURL: baseURL!,
    viewport,
    locale: locale!,
    isMobile,
    hasTouch,
    storageState: { cookies: [], origins: [] },
  });
  try {
    const guest = await context.newPage();
    const id = crypto.randomUUID().slice(0, 8);
    await guest.goto('/register');
    await fillRegistration(guest, 'Гість ' + id, `guest-${id}@example.test`, 'fictional-guest-password');
    await button(guest, 'Створити обліковий запис').click();
    await expect(guest).toHaveURL('/yards');
    await guest.getByRole('link', { name: tr('Знайти двір') }).click();
    await field(guest, 'Назва двору').fill(name);
    await button(guest, 'Шукати').click();
    await button(guest, 'Попроситися').click();
    await expect(guest.getByText(tr('Запит чекає на рішення'))).toBeVisible();

    await page.goto('/yards/' + yard.id);
    await page.getByRole('button', { name: new RegExp('(Запити на приєднання|Requests to join): 1') }).click();
    await page.getByRole('button', { name: new RegExp('^(Прийняти|Accept): Гість ' + id) }).click();
    await expect(page.getByRole('dialog').getByRole('status')).toHaveText(tr('Запитів більше немає.'));

    await button(guest, 'Шукати').click();
    await guest.getByRole('link', { name: tr('Відкрити двір') }).click();
    await expect(guest).toHaveURL('/yards/' + yard.id);
    await expect(guest.getByRole('link', { name: tr('Редагувати план') })).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test('an application administrator sees every yard and deletes one @phone', async ({ page, request }) => {
  const yard = await createViaApi(request, invented('Двір на видалення'));
  const name = yard.document.yard.name;
  await page.goto('/admin/yards');
  const remove = page.getByRole('button', { name: tr('Видалити') + ': ' + name, exact: true });
  const more = button(page, 'Показати більше');
  // Other tests leave yards behind, so the row can be on a later page.
  await expect(remove.or(more).first()).toBeVisible();
  while (!(await remove.isVisible())) await more.click();
  await expect(page.getByRole('link', { name: tr('Редагувати') + ': ' + name, exact: true })).toBeVisible();
  await remove.click();
  await button(page, 'Видалити назавжди').click();
  await expect(page.getByRole('status').filter({ hasText: name })).toBeVisible();
  await expect(remove).toHaveCount(0);
  expect((await request.get('/api/yards/' + yard.id)).status()).toBe(404);
});

test('an application administrator renames and deletes an account @phone', async ({ page, browser, baseURL }) => {
  const id = crypto.randomUUID().slice(0, 8);
  const context = await browser.newContext({ baseURL: baseURL!, storageState: { cookies: [], origins: [] } });
  const joined = await context.request.post('/api/auth/register', {
    headers: { Origin: new URL(baseURL!).origin },
    data: { name: 'Зайвий ' + id, email: `extra-${id}@example.test`, password: 'fictional-extra-password' },
  });
  expect(joined.status()).toBe(201);
  await context.close();

  await page.goto('/admin/users');
  const button_ = (action: 'Редагувати' | 'Видалити', name: string) =>
    page.getByRole('button', {
      name: new RegExp(`^(${action === 'Редагувати' ? 'Редагувати|Edit' : 'Видалити|Delete'}): ${name}$`),
    });
  // Accounts are ordered by ID, so the new one can be on any page.
  const find = async (name: string) => {
    const more = button(page, 'Показати більше');
    await expect(button_('Видалити', name).or(more).first()).toBeVisible();
    while (!(await button_('Видалити', name).isVisible())) await more.click();
  };
  await find('Зайвий ' + id);
  await button_('Редагувати', 'Зайвий ' + id).click();
  await field(page, 'Ім’я').fill('Новий ' + id);
  await page
    .getByRole('dialog')
    .getByRole('button', { name: tr('Зберегти'), exact: true })
    .click();
  await expect(page.getByRole('status').filter({ hasText: 'Новий ' + id })).toBeVisible();
  await find('Новий ' + id);
  await button_('Видалити', 'Новий ' + id).click();
  await button(page, 'Видалити назавжди').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(button_('Видалити', 'Новий ' + id)).toHaveCount(0);
});

test.describe('public pages', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('home links to registration, login and an editable guest demo @phone', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('img', { name: tr('План вигаданого Липового двору') })).toBeVisible();
    await expect(page.getByRole('link', { name: tr('Увійти'), exact: true })).toHaveCount(2);
    const yard = page.getByRole('img', { name: tr('Вигаданий двір з рівня вулиці') });
    await expect(yard).toHaveAttribute('src', '/home/hero-day.webp');
    await button(page, 'Вечір').click();
    await expect(yard).toHaveAttribute('src', '/home/hero-dusk.webp');
    await button(page, 'День').click();
    await expect(yard).toHaveAttribute('src', '/home/hero-day.webp');
    await page.getByRole('link', { name: tr('Створити свій двір'), exact: true }).click();
    await expect(page).toHaveURL('/register');
    await expect(field(page, 'Email')).toBeVisible();
    await expect(field(page, 'Посилання-запрошення')).toHaveCount(0);
    await button(page, 'У мене є запрошення').click();
    await expect(field(page, 'Посилання-запрошення')).toBeVisible();
    await page.getByRole('link', { name: tr('Увійти зі своїм обліковим записом') }).click();
    await expect(page).toHaveURL('/login');
    await expect(page.getByRole('heading', { name: tr('Увійти') })).toBeVisible();
    await page.goto('/');
    await page.getByRole('link', { name: tr('Відкрити демо') }).click();
    await expect(page).toHaveURL('/demo');
    await page.getByRole('link', { name: tr('Редагувати план') }).click();
    await expect(page).toHaveURL('/demo/edit');
    const name = field(page, 'Назва двору');
    if (!(await name.isVisible())) await button(page, 'Контур двору').click();
    await name.fill('Демо');
    await name.press('Enter');
    await expect(button(page, 'На головну')).toHaveText('Демо');
    await expect(button(page, 'Зберегти')).toHaveCount(0);
  });

  test('a new account creates a yard, and an application administrator reviews it @phone', async ({
    page,
    browser,
    context,
    baseURL,
    viewport,
    locale,
    isMobile,
    hasTouch,
    allowedErrors,
  }) => {
    // The invitation that the server refuses for a waiting yard.
    allowedErrors.push(/status of 409/);
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude: 49.5, longitude: 24.25 });
    const id = crypto.randomUUID().slice(0, 8);
    const email = 'fiction-' + id + '@example.test';
    const yardTitle = 'Двір на розгляді ' + id;
    await page.goto('/register');
    await fillRegistration(page, 'Заявник ' + id, email, 'fictional-applicant-password');
    await page.getByLabel(tr('Пароль ще раз'), { exact: true }).fill('fictional-applicant-passwort');
    await button(page, 'Створити обліковий запис').click();
    await expect(page.getByRole('alert').filter({ hasText: tr('Паролі не збігаються.') })).toBeVisible();
    await page.getByLabel(tr('Пароль ще раз'), { exact: true }).fill('fictional-applicant-password');
    await button(page, 'Створити обліковий запис').click();
    await expect(page).toHaveURL('/yards');

    await button(page, 'Створити двір').click();
    await field(page, 'Назва двору').fill(yardTitle);
    await page.getByText(tr('Адреса й місце (необов’язково)')).click();
    await field(page, 'Адреса').fill('вул. Вигадана, 1');
    await button(page, 'Моє місце').click();
    await expect(field(page, 'Широта')).toHaveValue('49.5');
    await button(page, 'Прямокутник').click();
    await button(page, 'Створити прямокутник').click();
    const yardId = await save(page);
    const waiting = page.getByText(
      tr('Двір чекає на розгляд. План можна малювати, а запрошення відкриються після погодження.'),
    );
    await expect(waiting).toBeVisible();
    await button(page, 'Обліковий запис').click();
    await button(page, 'Створити запрошення').click();
    await expect(
      page.getByRole('alert').filter({ hasText: tr('Запрошення стануть доступними, коли двір погодять.') }),
    ).toBeVisible();
    await button(page, 'Адреса й місце').click();
    await expect(field(page, 'Адреса')).toHaveValue('вул. Вигадана, 1');
    await expect(field(page, 'Довгота')).toHaveValue('24.25');
    await field(page, 'Довгота').fill('');
    await button(page, 'Зберегти').last().click();
    await expect(page.getByRole('alert').filter({ hasText: /\S/ })).toBeVisible();
    await field(page, 'Довгота').fill('24');
    await button(page, 'Зберегти').last().click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    const admin = await browser.newContext({
      baseURL: baseURL!,
      viewport,
      locale: locale!,
      isMobile,
      hasTouch,
      colorScheme: 'dark',
      storageState: { cookies: [], origins: [] },
    });
    try {
      const review = await admin.newPage();
      await review.goto('/admin');
      await expect(review).toHaveURL('/login?next=admin');
      await field(review, 'Email або ім’я користувача').fill(appAdminAccount.username);
      await review.getByLabel(tr('Пароль'), { exact: true }).fill(appAdminAccount.password);
      await button(review, 'Увійти').click();
      await expect(review).toHaveURL('/admin');
      await expect(review.getByRole('link', { name: tr('Створити двір'), exact: true })).toBeVisible();
      const section = (name: string) =>
        review.getByRole('navigation').getByRole('link', { name: new RegExp('^' + tr(name)) });
      await section('Заявки').click();
      await expect(review).toHaveURL('/admin/requests');

      // "Відхилити" is also another button of the application, so the English name is written here.
      const action = (name: RegExp) =>
        review.getByRole('button', { name: new RegExp(`^(${name.source}): ${yardTitle}$`) });
      const plan = review.getByRole('link', { name: tr('Переглянути план') + ': ' + yardTitle, exact: true });
      // Other runs of this test leave yards behind, so a row can be on a later page.
      const find = async () => {
        const more = button(review, 'Показати більше');
        await expect(plan.or(more).first()).toBeVisible();
        while (!(await plan.isVisible())) await more.click();
      };
      await find();
      await plan.click();
      await expect(review).toHaveURL('/yards/' + yardId);
      await expect(
        review.getByText(tr('Двір чекає на розгляд. Ви не учасник: можна редагувати двір і пересувати авто.')),
      ).toBeVisible();
      await expect(button(review, 'Поставити вручну')).toBeHidden();
      // The plan of a yard of others is open to change.
      await review.getByRole('link', { name: tr('Редагувати план') }).click();
      await expect(review.getByTestId('vertex-0')).toBeVisible();
      await expect(button(review, 'Проїзди')).toBeVisible();

      await review.goto('/admin/requests');
      await find();
      await action(/Відхилити|Decline/).click();
      await expect(plan).toHaveCount(0);

      await page.reload();
      await expect(page.getByText(tr('Двір відхилено. Виправте план і надішліть ще раз.'))).toBeVisible();
      await button(page, 'Надіслати ще раз').click();
      await expect(waiting).toBeVisible();

      await review.reload();
      await find();
      await action(/Погодити|Approve/).click();
      await expect(plan).toHaveCount(0);

      await section('Користувачі').click();
      await expect(review).toHaveURL('/admin/users');
      // Accounts are ordered by ID, so the new one can be on any page.
      const row = review.getByRole('listitem').filter({ hasText: email });
      const more = button(review, 'Показати більше');
      await expect(row.or(more).first()).toBeVisible();
      while (!(await row.isVisible())) await more.click();

      await review.getByRole('link', { name: 'Green Street' }).click();
      // The first page redraws its menu once the yard is loaded, which can close it under the pointer.
      await expect(async () => {
        const signOut = button(review, 'Вийти');
        if (!(await signOut.isVisible())) await button(review, 'Обліковий запис').click();
        await signOut.click({ timeout: 2000 });
      }).toPass();
      await expect(review.locator('header').getByRole('link', { name: tr('Увійти'), exact: true })).toBeVisible();
    } finally {
      await admin.close();
    }

    await page.reload();
    await expect(button(page, 'Двори')).toHaveText(yardTitle);
    await expect(waiting).toHaveCount(0);
    // The list of yards on the map offers another one.
    await page.goto('/yards/' + yardId);
    await button(page, 'Двори').click();
    await page.getByRole('link', { name: tr('Створити двір'), exact: true }).click();
    await expect(page).toHaveURL('/yards?new=1');
    await expect(page.getByRole('dialog', { name: tr('Новий двір') })).toBeVisible();

    await page.goto('/admin');
    await expect(page.getByText(tr('Ця сторінка доступна лише адміністратору застосунку.'))).toBeVisible();
    await page.goto('/?home');
    await expect(page.getByRole('link', { name: tr('Адмінка'), exact: true })).toHaveCount(0);
  });
});
