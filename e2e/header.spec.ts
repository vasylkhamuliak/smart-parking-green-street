import { chooseLanguage, createViaApi, expect, invented, test } from './support.ts';

// Theme, language and account stand at one place on every screen and in both languages.
test('the header keeps its controls in place between screens and languages @phone', async ({ page, request }) => {
  const yard = await createViaApi(request, invented('Двір із шапкою'));
  const places: Record<string, number[]> = {};
  // Each screen with something that shows it has finished loading.
  for (const [path, ready] of [
    ['/?home', 'header button.account-button'],
    ['/yards/' + yard.id, '.parking-summary'],
    ['/yards/' + yard.id + '/edit', 'header .save'],
  ] as const) {
    await page.goto(path);
    await expect(page.locator(ready)).toBeVisible();
    for (const language of ['Українська', 'English']) {
      await chooseLanguage(page, language);
      const boxes = [];
      for (const selector of ['.theme', '.languages', '.account-button']) {
        const box = (await page.locator('header ' + selector).boundingBox())!;
        boxes.push(Math.round(box.x), Math.round(box.y + box.height / 2), Math.round(box.width));
      }
      places[path + ' ' + language] = boxes;
    }
  }
  const [first, ...rest] = Object.entries(places);
  for (const [screen, boxes] of rest) expect(boxes, `${screen} against ${first![0]}`).toEqual(first![1]);
});

test('the editor header fits a narrow phone @phone', async ({ page, request }) => {
  const yard = await createViaApi(request, invented('Двір із дуже довгою назвою біля парку'));
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/yards/' + yard.id + '/edit');
  const account = page.locator('header .account-button');
  await expect(page.locator('header .save')).toBeVisible();
  await expect
    .poll(async () => {
      const box = await account.boundingBox();
      return box && box.x + box.width;
    })
    .toBeLessThanOrEqual(320);
});
