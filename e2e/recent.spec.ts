import { createViaApi, expect, invented, saveViaApi, test, yardName, tr } from './support.ts';
import { recentAccount } from './test-stack.ts';

// Its own account: yards saved by other tests are not in this list.
test('the application opens at the yard visited last, at first at the one saved last', async ({ page, baseURL }) => {
  // Signing in revokes the session the browser holds, and that one is shared by the other tests.
  await page.context().clearCookies();
  const signedIn = await page.request.post('/api/auth/sign-in', { headers: { Origin: baseURL! }, data: recentAccount });
  expect(signedIn.status()).toBe(200);
  const request = page.request;
  const older = await createViaApi(request, invented('Перший двір'));
  const newer = await createViaApi(request, invented('Другий двір'));

  await page.goto('/yards');
  await expect(yardName(page)).toHaveText(newer.document.yard.name);

  await expect(page).toHaveURL('/yards/' + newer.id);
  // A reload stays on this yard even if another yard becomes more recent.
  await saveViaApi(request, older, () => {});
  await page.reload();
  await expect(yardName(page)).toHaveText(newer.document.yard.name);
  // Saved later does not matter once a yard was visited: typing the address or the home screen icon leads there.
  for (const address of ['/yards', '/']) {
    await page.goto(address);
    await expect(page).toHaveURL('/yards/' + newer.id);
  }
  // The way back to the start page from inside the application stays open.
  await page.getByRole('link', { name: 'Green Street' }).click();
  await expect(page).toHaveURL('/');
  await expect(page.locator('.home-intro')).toBeVisible();
  await page.goto('/yards/' + older.id);
  await expect(yardName(page)).toHaveText(older.document.yard.name);
  await page.goto('/');
  await expect(page).toHaveURL('/yards/' + older.id);

  const manifest = await request.get('/manifest.webmanifest');
  expect(await manifest.json()).toMatchObject({ start_url: '/yards', display: 'standalone' });
  for (const icon of ['/icons/192.png', '/icons/512.png']) expect((await request.get(icon)).status()).toBe(200);

  await yardName(page).click();
  const list = page.getByRole('dialog', { name: tr('Двори') });
  const selectYard = list.getByRole('link', { name: newer.document.yard.name });
  await selectYard.click();
  await expect(yardName(page)).toHaveText(newer.document.yard.name);
  await expect(page).toHaveURL('/yards/' + newer.id);

  // A foreign value in the storage is ignored: the yard saved last opens.
  for (const value of ['.', '..', '?recent=1', 'x'.repeat(100_000)]) {
    await page.evaluate((text) => {
      const key = Object.keys(localStorage).find((name) => name.endsWith(':yard'))!;
      localStorage.setItem(key, text);
    }, value);
    await page.goto('/yards');
    await expect(page).toHaveURL('/yards/' + older.id);
  }
});
