import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { importDraft } from '../packages/yard/src/import-draft.ts';
import type { YardDocument } from '../packages/yard/src/model.ts';
import { button, expect, fill, save, status, stored, test, yardName } from './support.ts';

const draft = fileURLToPath(new URL('../packages/yard/fixtures/draft/courtyard-draft.json', import.meta.url));

test('the old draft format imports exactly, can be edited and reloads @phone', async ({ page, request, hasTouch }) => {
  const imported = importDraft(JSON.parse(readFileSync(draft, 'utf8')), 'courtyard-draft');
  if (!imported.ok) throw new Error('the fixture must be valid');
  const expected = (id: string): YardDocument => ({
    yard: { ...imported.document.yard, id },
    snapshot: { ...imported.document.snapshot!, yardId: id },
  });

  await page.route('**/api/yards{,?*}', (route) =>
    route.request().method() === 'GET' ? route.fulfill({ json: { items: [], nextAfter: null } }) : route.continue(),
  );
  await page.goto('/yards');
  const chooser = page.waitForEvent('filechooser');
  await button(page, 'Імпортувати JSON').click();
  await (await chooser).setFiles(draft);
  await expect(yardName(page)).toHaveText('courtyard-draft');
  await expect(page.getByTestId(/^vehicle-/)).toHaveCount(6);

  const id = await save(page);
  expect((await stored(request, id)).document).toEqual(expected(id));

  const car = page.getByTestId('vehicle-vehicle-1');
  if (hasTouch) {
    await car.tap();
    // The closed bottom panel is opened by the button named after the selection.
    await button(page, 'Авто').tap();
  } else await car.click();
  await fill(page, 'X', 7.25);
  await fill(page, 'Кут повороту', 12);
  await save(page);

  const edited = expected(id);
  edited.snapshot!.positions[0] = { vehicleId: 'vehicle-1', center: { x: 7.25, y: 5 }, headingDeg: 12 };
  const record = await stored(request, id);
  expect(record.document).toEqual(edited);
  expect(record.revision).toBe(2);

  await page.reload();
  await expect(status(page, 'Збережено')).toBeVisible();
  await expect(yardName(page)).toHaveText('courtyard-draft');
  await expect(page.getByTestId(/^vehicle-/)).toHaveCount(6);
});
