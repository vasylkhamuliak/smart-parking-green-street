import {
  button,
  createViaApi,
  expect,
  invented,
  mapper,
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
}) => {
  const yard = await createViaApi(request, invented('Двір із рядами', corners));
  await open(page, yard);
  const { at } = await mapper(page, corners);
  await button(page, 'Зони паркування').click();
  await button(page, 'Паркомісця').click();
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
  await press(page, at(spaces[0]!.center), hasTouch);
  await page.keyboard.press('Delete');
  await expect(page.locator('.plan-space')).toHaveCount(5);
  await save(page);

  await page.goto('/yards/' + yard.id);
  await expect(page.locator('.parking-summary strong')).toHaveText('5');
  await expect(page.locator('.parking-plan .bay-kind')).toHaveCount(5);
});
