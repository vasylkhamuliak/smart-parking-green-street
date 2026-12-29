import { button, expect, map, test } from './support.ts';

test('the first visit offers create and import, and no demo yard', async ({ page }) => {
  // Other tests share the database, so only the empty list itself is stubbed.
  await page.route('**/api/yards', (route) => route.fulfill({ json: [] }));
  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'Створіть перший двір' })).toBeVisible();
  await expect(button(page, 'Створити двір')).toBeVisible();
  await expect(button(page, 'Імпортувати JSON')).toBeVisible();
  await expect(map(page)).toHaveCount(0);
  await expect(page).toHaveURL('/');
});
