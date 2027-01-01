import type { Page } from '@playwright/test';
import { button, createViaApi, expect, field, invented, open, test, tr } from './support.ts';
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
    await expect(button(guest, 'Подати заявку')).toBeVisible();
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

  test('a new account waits for approval before it can create a yard @phone', async ({
    page,
    browser,
    baseURL,
    viewport,
    locale,
    isMobile,
    hasTouch,
  }) => {
    const id = crypto.randomUUID().slice(0, 8);
    const email = 'fiction-' + id + '@example.test';
    const person = 'Заявник ' + id;
    await page.goto('/register');
    await fillRegistration(page, person, email, 'fictional-applicant-password');
    await page.getByLabel(tr('Пароль ще раз'), { exact: true }).fill('fictional-applicant-passwort');
    await button(page, 'Подати заявку').click();
    await expect(page.getByRole('alert').filter({ hasText: tr('Паролі не збігаються.') })).toBeVisible();
    await page.getByLabel(tr('Пароль ще раз'), { exact: true }).fill('fictional-applicant-password');
    await button(page, 'Подати заявку').click();
    await expect(page).toHaveURL('/yards');
    await expect(page.getByText(tr('Заявка чекає на погодження'))).toBeVisible();
    await expect(button(page, 'Створити двір')).toHaveCount(0);

    await page.getByRole('link', { name: 'Green Street' }).click();
    await expect(page).toHaveURL('/');
    await expect(page.getByRole('link', { name: tr('Увійти'), exact: true })).toHaveCount(0);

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
      const admin = await context.newPage();
      await admin.goto('/admin');
      await expect(admin).toHaveURL('/login?next=admin');
      await field(admin, 'Email або ім’я користувача').fill(appAdminAccount.username);
      await admin.getByLabel(tr('Пароль'), { exact: true }).fill(appAdminAccount.password);
      await button(admin, 'Увійти').click();
      await expect(admin).toHaveURL('/admin');
      await expect(admin.getByRole('heading', { name: tr('Чекають на рішення') })).toBeVisible();
      const section = (name: string) =>
        admin.getByRole('navigation').getByRole('link', { name: new RegExp('^' + tr(name)) });
      await section('Заявки').click();
      await expect(admin).toHaveURL('/admin/requests');

      const decide = (action: string) =>
        admin.getByRole('button', { name: tr(action) + ': ' + person + ', ' + email, exact: true });
      const tab = (name: string) => admin.getByRole('button', { name: new RegExp('^' + tr(name)) });
      // Other runs of this test leave decided accounts, so a row can be on a later page.
      const find = async (action: string) => {
        const more = button(admin, 'Показати більше');
        await expect(decide(action).or(more).first()).toBeVisible();
        while (!(await decide(action).isVisible())) await more.click();
        return decide(action);
      };
      await (await find('Погодити')).click();
      await expect(decide('Погодити')).toHaveCount(0);
      await tab('Погоджені').click();
      await (await find('Відкликати')).click();
      await expect(decide('Відкликати')).toHaveCount(0);
      await tab('Відхилені').click();
      await expect(admin).toHaveURL(/status=REJECTED/);
      await admin.reload();
      await expect(tab('Відхилені')).toHaveAttribute('aria-pressed', 'true');
      await (await find('Погодити')).click();
      await expect(decide('Погодити')).toHaveCount(0);

      await section('Користувачі').click();
      await expect(admin).toHaveURL('/admin/users');
      // Accounts are ordered by ID, so the new one can be on any page.
      const row = admin.getByRole('listitem').filter({ hasText: email });
      const more = button(admin, 'Показати більше');
      await expect(row.or(more).first()).toBeVisible();
      while (!(await row.isVisible())) await more.click();
      await expect(row).toContainText(tr('Створює двори'));

      await admin.getByRole('link', { name: 'Green Street' }).click();
      await expect(admin).toHaveURL('/');
      await expect(admin.getByRole('img', { name: tr('План вигаданого Липового двору') })).toBeVisible();
      await button(admin, 'Обліковий запис').click();
      await expect(admin.getByRole('link', { name: tr('Адмінка'), exact: true })).toBeVisible();
      await button(admin, 'Вийти').click();
      await expect(admin).toHaveURL('/');
      await expect(admin.locator('header').getByRole('link', { name: tr('Увійти'), exact: true })).toBeVisible();
    } finally {
      await context.close();
    }

    await page.goto('/admin');
    await expect(page.getByText(tr('Ця сторінка доступна лише адміністратору застосунку.'))).toBeVisible();
    await page.goto('/?home');
    await expect(page.getByRole('link', { name: tr('Адмінка'), exact: true })).toHaveCount(0);
    await page.getByRole('link', { name: tr('Двори'), exact: true }).click();
    await expect(button(page, 'Створити двір')).toBeVisible();
  });
});
