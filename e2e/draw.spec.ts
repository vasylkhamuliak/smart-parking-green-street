import {
  button,
  centre,
  expect,
  field,
  map,
  onMap,
  press,
  save,
  status,
  stored,
  test,
  unique,
  yardName,
} from './support.ts';

// An L shape: the fourth point is the inner corner.
const outline = [
  [0.25, 0.3],
  [0.75, 0.3],
  [0.75, 0.45],
  [0.5, 0.45],
  [0.5, 0.65],
  [0.25, 0.65],
] as const;

test('a concave outline drawn point by point survives save and reload @phone', async ({ page, request, hasTouch }) => {
  const name = unique('Двір буквою Г');
  // A stubbed empty list gives the first-visit screen.
  await page.route('**/api/yards{,?*}', (route) =>
    route.request().method() === 'GET' ? route.fulfill({ json: { items: [], nextAfter: null } }) : route.continue(),
  );
  await page.goto('/yards');
  await button(page, 'Створити двір').click();
  await field(page, 'Назва двору').fill(name);
  await button(page, 'Намалювати контур').click();
  await expect(map(page)).toBeVisible();

  const clicked = [];
  for (const [x, y] of outline) {
    const point = await onMap(page, x, y);
    clicked.push(point);
    await press(page, point, hasTouch);
  }
  // Touch closes with the button, the mouse by clicking the first point again.
  if (hasTouch) await button(page, 'Готово').tap();
  else await press(page, clicked[0]!, false);

  await expect(page.getByTestId(/^vertex-/)).toHaveCount(outline.length);
  // Every handle is where the point was put, give or take grid snapping.
  for (const [i, point] of clicked.entries()) {
    const handle = await centre(page.getByTestId('vertex-' + i));
    expect(Math.hypot(handle.x - point.x, handle.y - point.y)).toBeLessThan(8);
  }

  const id = await save(page);
  const before = (await stored(request, id)).document.yard.boundary.vertices;
  expect(before).toHaveLength(outline.length);
  const [, b, c, d, e] = before;
  // Turning the other way at the inner corner is what makes the shape concave.
  const turn = (p: typeof b, q: typeof b, r: typeof b) =>
    Math.sign((q!.x - p!.x) * (r!.y - q!.y) - (q!.y - p!.y) * (r!.x - q!.x));
  expect(turn(c, d, e)).toBe(-turn(b, c, d));

  await page.reload();
  await expect(yardName(page)).toHaveText(name);
  await expect(status(page, 'Збережено')).toBeVisible();
  await expect(page.getByTestId(/^vertex-/)).toHaveCount(outline.length);
  expect((await stored(request, id)).document.yard.boundary.vertices).toEqual(before);
});
