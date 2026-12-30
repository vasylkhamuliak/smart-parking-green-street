import { createViaApi, expect, invented, test } from './support.ts';

// Theme, language and account stand at one place on every screen and in both languages.
test('the header keeps its controls in place between screens and languages @phone', async ({ page, request }) => {
  const yard = await createViaApi(request, invented('Двір із шапкою'));
  const places: Record<string, number[]> = {};
  // Each screen with something that shows it has finished loading.
  for (const [path, ready] of [
    ['/', 'header button.account-button'],
    ['/yards/' + yard.id, '.parking-summary'],
    ['/yards/' + yard.id + '/edit', 'header .save'],
  ] as const) {
    await page.goto(path);
    await expect(page.locator(ready)).toBeVisible();
    for (const language of ['Українська', 'English']) {
      const other = page.locator('header .languages').getByRole('button', { name: language });
      if (await other.isVisible()) await other.click();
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
