import {
  button,
  createViaApi,
  expect,
  invented,
  map,
  open,
  save,
  status,
  stored,
  test,
  yardName,
  tr,
} from './support.ts';

test('the first visit offers create, import and a demo', async ({ page }) => {
  // Other tests share the database, so only the empty list itself is stubbed.
  await page.route('**/api/yards{,?*}', (route) => route.fulfill({ json: { items: [], nextAfter: null } }));
  await page.goto('/yards');

  await expect(page.getByRole('heading', { name: tr('Створіть перший двір') })).toBeVisible();
  await expect(button(page, 'Створити двір')).toBeVisible();
  await expect(button(page, 'Імпортувати JSON')).toBeVisible();
  await expect(button(page, 'Відкрити демо')).toBeVisible();
  await expect(map(page)).toHaveCount(0);
  await expect(page).toHaveURL('/yards');
});

test('one click opens the demo, and nothing is stored until it is saved @phone', async ({ page, request }) => {
  const writes: string[] = [];
  page.on('request', (r) => {
    if (r.method() !== 'GET') writes.push(r.method());
  });
  await page.route('**/api/yards{,?*}', (route) =>
    route.request().method() === 'GET' ? route.fulfill({ json: { items: [], nextAfter: null } }) : route.continue(),
  );
  await page.goto('/yards');
  await button(page, 'Відкрити демо').click();
  await expect(yardName(page)).toHaveText(tr('Липовий двір'));
  await expect(page.getByTestId(/^vehicle-/)).toHaveCount(19);
  await expect(status(page, 'Демо, не збережено')).toBeAttached();
  await expect(page.getByTestId('notices')).toHaveCount(0);
  expect(writes).toEqual([]);

  const id = await save(page);
  expect(writes).toEqual(['POST']);
  expect((await stored(request, id)).document.snapshot!.positions).toHaveLength(19);
});

test('the demo leaves a stored yard unchanged and closes without a question', async ({ page, request }) => {
  const record = await createViaApi(request, invented('Збережений'));
  const questions: string[] = [];
  page.on('dialog', (dialog) => {
    questions.push(dialog.message());
    void dialog.accept();
  });
  await open(page, record);
  await yardName(page).click();
  await button(page, 'Відкрити демо').click();
  await expect(yardName(page)).toHaveText(tr('Липовий двір'));
  await expect(page).toHaveURL('/yards');
  await page.goto(`/yards/${record.id}/edit`);
  await expect(yardName(page)).toHaveText(record.document.yard.name);
  expect(questions).toEqual([]);
  expect(await stored(request, record.id)).toEqual(record);
});
