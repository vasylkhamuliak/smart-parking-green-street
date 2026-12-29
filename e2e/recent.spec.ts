import { createViaApi, expect, invented, saveViaApi, test, yardName, tr } from './support.ts';

// Runs in its own project after the others: nothing else may save meanwhile.
test('the start page opens the most recently saved yard, and the list opens another', async ({ page, request }) => {
  const older = await createViaApi(request, invented('Перший двір'));
  const newer = await createViaApi(request, invented('Другий двір'));

  await page.goto('/');
  await expect(yardName(page)).toHaveText(newer.document.yard.name);

  await expect(page).toHaveURL('/yards/' + newer.id);
  // A reload stays on this yard even if another yard becomes more recent.
  await saveViaApi(request, older, () => {});
  await page.reload();
  await expect(yardName(page)).toHaveText(newer.document.yard.name);
  await page.goto('/');
  await expect(yardName(page)).toHaveText(older.document.yard.name);
  await expect(page).toHaveURL('/yards/' + older.id);

  await yardName(page).click();
  const list = page.getByRole('dialog', { name: tr('Двори') });
  await list.getByRole('button', { name: newer.document.yard.name }).click();
  await expect(yardName(page)).toHaveText(newer.document.yard.name);
  await expect(page).toHaveURL('/yards/' + newer.id);
});
