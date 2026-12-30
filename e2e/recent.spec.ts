import { createViaApi, expect, invented, saveViaApi, test, yardName, tr } from './support.ts';

// Runs in its own project after the others: nothing else may save meanwhile.
test('the start page opens the most recently saved yard, and the list opens another', async ({ page, request }) => {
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
  const more = list.getByRole('button', { name: tr('Показати більше дворів') });
  const rows = list.getByRole('button').filter({ has: page.locator('small') });
  await expect(selectYard.or(more).first()).toBeVisible();
  while (!(await selectYard.isVisible())) {
    const loaded = await rows.count();
    await more.click();
    await expect.poll(() => rows.count()).toBeGreaterThan(loaded);
  }
  await selectYard.click();
  await expect(yardName(page)).toHaveText(newer.document.yard.name);
  await expect(page).toHaveURL('/yards/' + newer.id);
});
