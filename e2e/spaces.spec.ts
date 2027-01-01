import {
  button,
  createViaApi,
  expect,
  invented,
  mapper,
  map,
  open,
  press,
  rect,
  save,
  stored,
  test,
  tr,
} from './support.ts';

const corners = rect(30, 20);

test('an administrator draws a row of spaces, changes one and sees them on the map @phone', async ({
  page,
  request,
  hasTouch,
  isMobile,
}) => {
  const yard = await createViaApi(request, invented('Двір із рядами', corners));
  await open(page, yard);
  await button(page, 'Зони паркування').click();
  await button(page, 'Паркомісця').click();
  // A small phone shows the yard so small that the magnet steps by two metres.
  for (let i = 0; isMobile && i < 3; i++) await button(page, 'Збільшити').click();
  const { at } = await mapper(page, corners);
  await press(page, at({ x: 5, y: 0 }), hasTouch);
  await press(page, at({ x: 15, y: 0 }), hasTouch);
  const preview = page.getByTestId('row-space');
  await expect(preview).toHaveCount(4);

  // The end of the line can be dragged.
  const handle = (await page.getByTestId('row-end-1').boundingBox())!;
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(at({ x: 20.2, y: 0 }).x, at({ x: 20.2, y: 0 }).y, { steps: 4 });
  await page.mouse.up();
  await expect(preview).toHaveCount(6);
  await page.getByRole('combobox', { name: tr('Тип') }).selectOption('electric');
  await page.locator('.row-panel button.primary').click();

  // The tool stays for the next row, and the added spaces are part of the plan.
  await expect(preview).toHaveCount(0);
  await expect(page.locator('.plan-space')).toHaveCount(6);
  await save(page);
  const spaces = (await stored(request, yard.id)).document.yard.parkingSpaces!;
  expect(spaces).toHaveLength(6);
  expect(spaces[0]).toMatchObject({ kind: 'electric', width: 2.5, length: 5 });

  // A phone hides the toolbar while a tool draws, so the panel's own cross leaves the tool.
  await page.locator('.row-panel > button:last-child').click();
  await expect(page.locator('.row-panel')).toHaveCount(0);
  const restored = await mapper(page, corners);
  await press(page, restored.at(spaces[0]!.center), hasTouch);
  await page.keyboard.press('Delete');
  await expect(page.locator('.plan-space')).toHaveCount(5);
  await save(page);

  await page.goto('/yards/' + yard.id);
  await expect(page.locator('.parking-summary strong')).toHaveText('5');
  await expect(page.locator('.parking-plan .bay-kind')).toHaveCount(5);
});

test('the allowed zones fill with spaces of the chosen kind @phone', async ({ page, request }) => {
  const zones = [{ id: 'zone-1', kind: 'allowed' as const, polygon: rect(10, 5) }];
  const plan = invented('Двір із зонами', corners);
  plan.yard.parkingZones = zones;
  const yard = await createViaApi(request, plan);
  await open(page, yard);
  await button(page, 'Зони паркування').click();
  await button(page, 'Паркомісця').click();
  await button(page, 'Заповнити зони').click();
  await expect(page.getByTestId('row-space')).toHaveCount(4);
  await page.getByRole('combobox', { name: tr('Тип') }).selectOption('accessible');
  await page.locator('.row-panel button.primary').click();

  await expect(page.locator('.plan-space')).toHaveCount(4);
  // Nothing is left to suggest, so the offer goes.
  await expect(button(page, 'Заповнити зони')).toHaveCount(0);
  await save(page);
  const spaces = (await stored(request, yard.id)).document.yard.parkingSpaces!;
  expect(spaces.map((space) => space.kind)).toEqual(Array(4).fill('accessible'));
});

test('a long yard name keeps the header of the map on one line @phone', async ({ page, request }) => {
  const yard = await createViaApi(request, invented('Двір із дуже довгою вигаданою назвою біля парку', corners));
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/yards/' + yard.id);
  const brand = (await page.locator('.parking header .brand').boundingBox())!;
  const account = (await page.locator('.parking header .account-button').boundingBox())!;
  expect(Math.abs(brand.y + brand.height / 2 - (account.y + account.height / 2))).toBeLessThan(4);
  expect(account.x + account.width).toBeLessThanOrEqual(320);
});

test('zone preview and object sheet stay clear of settings @phone', async ({ page, request, hasTouch }) => {
  const plan = invented('Двір із нижнім рядом', corners);
  plan.yard.parkingZones = [
    { id: 'bottom', kind: 'allowed', polygon: rect(10, 5).map((p) => ({ ...p, y: p.y + 15 })) },
  ];
  await open(page, await createViaApi(request, plan));
  await button(page, 'Зони паркування').click();
  await button(page, 'Паркомісця').click();
  await button(page, 'Заповнити зони').click();
  const preview = page.getByTestId('row-space');
  await expect(preview).toHaveCount(4);
  await expect
    .poll(async () =>
      preview.evaluateAll((rows) =>
        rows.every(
          (row) =>
            row.getBoundingClientRect().bottom < document.querySelector('.row-panel')!.getBoundingClientRect().top,
        ),
      ),
    )
    .toBe(true);
  await button(page, 'Об’єкти').click();
  if (hasTouch) await expect(page.locator('.row-panel')).toBeHidden();
});

test('warnings leave save visible and zoom to the whole space @phone', async ({ page, request }) => {
  const plan = invented('Двір із зауваженням', corners);
  plan.yard.parkingSpaces = [
    { id: 'outside', center: { x: 10, y: 1 }, headingDeg: 0, length: 5, width: 2.5, kind: 'standard' },
  ];
  await open(page, await createViaApi(request, plan));
  const saveButton = button(page, 'Зберегти');
  expect(await saveButton.evaluate((e) => e.getBoundingClientRect().right)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  );
  await page.getByTestId('notices').click();
  await page.locator('.issues button').first().click();
  const space = page.locator('.plan-space').first();
  await expect(space).toBeInViewport({ ratio: 0.99 });
  const canvas = await map(page).boundingBox();
  expect((await space.boundingBox())!.y).toBeGreaterThan(canvas!.y);
});
