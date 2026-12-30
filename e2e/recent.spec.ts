import { createViaApi, expect, invented, saveViaApi, test, yardName, tr } from './support.ts';
import { recentAccount } from './test-stack.ts';

// Its own account: yards saved by other tests are not in this list.
test('the start page opens the most recently saved yard, and the list opens another', async ({ page, baseURL }) => {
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
  await page.goto('/yards');
  await expect(yardName(page)).toHaveText(older.document.yard.name);
  await expect(page).toHaveURL('/yards/' + older.id);

  await yardName(page).click();
  const list = page.getByRole('dialog', { name: tr('Двори') });
  const selectYard = list.getByRole('button', { name: newer.document.yard.name });
  await selectYard.click();
  await expect(yardName(page)).toHaveText(newer.document.yard.name);
  await expect(page).toHaveURL('/yards/' + newer.id);
});
