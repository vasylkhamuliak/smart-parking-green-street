import { button, createViaApi, expect, field, invented, open, test, tr } from './support.ts';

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
    await expect(guest.getByRole('heading', { name: tr('Приєднатися до двору') })).toBeVisible();
    const username = 'fiction-' + crypto.randomUUID().slice(0, 8);
    await field(guest, 'Ім’я користувача').fill(username);
    await guest.getByLabel(tr('Пароль'), { exact: true }).fill('fictional-resident-password');
    await button(guest, 'Створити обліковий запис і приєднатися').click();
    await expect(guest).toHaveURL('/yards/' + yard.id);
    await expect(button(guest, 'Двори')).toHaveText(yard.document.yard.name);
    await button(guest, 'Обліковий запис').click();
    await button(guest, 'Вийти').click();
    await expect(guest.getByRole('heading', { name: tr('Увійти') })).toBeVisible();
    await expect(guest).toHaveURL('/');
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
