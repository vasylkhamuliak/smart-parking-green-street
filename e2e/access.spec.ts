import { button, createViaApi, expect, field, invented, open, test, tr } from './support.ts';
import { appAdminAccount } from './test-stack.ts';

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
    await guest.goto(await link.inputValue());
    await expect(guest.getByRole('heading', { name: tr('Зареєструватися') })).toBeVisible();
    const username = 'fiction-' + crypto.randomUUID().slice(0, 8);
    await field(guest, 'Ім’я користувача').fill(username);
    await guest.getByLabel(tr('Пароль'), { exact: true }).fill('fictional-resident-password');
    await button(guest, 'Створити обліковий запис і приєднатися').click();
    await expect(guest).toHaveURL('/yards/' + yard.id);
    await expect(button(guest, 'Двори')).toHaveText(yard.document.yard.name);
    await button(guest, 'Обліковий запис').click();
    await button(guest, 'Вийти').click();
    await expect(guest).toHaveURL('/');
    await guest.getByRole('link', { name: tr('Увійти'), exact: true }).click();
    await expect(guest).toHaveURL('/login');
    await field(guest, 'Ім’я користувача').fill(username);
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
    await page.getByRole('link', { name: tr('Зареєструватися'), exact: true }).click();
    await expect(page).toHaveURL('/register');
    await expect(field(page, 'Ім’я користувача')).toBeVisible();
    await expect(field(page, 'Посилання-запрошення')).toHaveCount(0);
    await button(page, 'У мене є запрошення').click();
    await expect(field(page, 'Посилання-запрошення')).toBeVisible();
    await page.getByRole('link', { name: tr('Увійти зі своїм обліковим записом') }).click();
    await expect(page).toHaveURL('/login');
    await expect(page.getByRole('heading', { name: tr('Увійти') })).toBeVisible();
    await page.goto('/');
    await page.getByRole('link', { name: tr('Відкрити демо') }).click();
    await expect(page).toHaveURL('/demo');
    const name = field(page, 'Назва двору');
    if (!(await name.isVisible())) await button(page, 'Контур двору').click();
    await name.fill('Демо');
    await name.press('Enter');
    await expect(button(page, 'На головну')).toHaveText('Демо');
    await expect(button(page, 'Зберегти')).toHaveCount(0);
  });

  test('a new account waits for approval before it can create a yard @phone', async ({ page, playwright, baseURL }) => {
    const username = 'fiction-' + crypto.randomUUID().slice(0, 8);
    await page.goto('/register');
    await field(page, 'Ім’я користувача').fill(username);
    await page.getByLabel(tr('Пароль'), { exact: true }).fill('fictional-applicant-password');
    await button(page, 'Подати заявку').click();
    await expect(page).toHaveURL('/yards');
    await expect(page.getByText(tr('Заявка чекає на погодження'))).toBeVisible();
    await expect(button(page, 'Створити двір')).toHaveCount(0);

    await page.getByRole('link', { name: 'Green Street' }).click();
    await expect(page).toHaveURL('/');
    await expect(page.getByRole('link', { name: tr('Увійти'), exact: true })).toHaveCount(0);

    const admin = await playwright.request.newContext({ baseURL: baseURL!, extraHTTPHeaders: { Origin: baseURL! } });
    try {
      expect((await admin.post('/api/auth/sign-in', { data: appAdminAccount })).status()).toBe(200);
      let after = '';
      let id: string | undefined;
      do {
        const found = await (await admin.get('/api/admin/requests' + after)).json();
        id = found.items.find((item: { username: string }) => item.username === username)?.id;
        after = '?after=' + found.nextAfter;
        if (!id) expect(found.nextAfter).not.toBeNull();
      } while (!id);
      expect((await admin.put('/api/admin/requests/' + id, { data: { status: 'APPROVED' } })).status()).toBe(200);
    } finally {
      await admin.dispose();
    }

    await page.getByRole('link', { name: tr('Двори'), exact: true }).click();
    await expect(button(page, 'Створити двір')).toBeVisible();
  });
});
