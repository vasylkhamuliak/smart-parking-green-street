import type { Page } from '@playwright/test';
import {
  button,
  centre,
  createViaApi,
  drag,
  expect,
  field,
  fill,
  invented,
  mapper,
  open,
  rect,
  save,
  stored,
  test,
  unique,
  tr,
} from './support.ts';

const area = (page: Page) => page.getByRole('definition').nth(0);
const perimeter = (page: Page) => page.getByRole('definition').nth(1);

async function expectVertex(page: Page, n: number, x: string, y: string) {
  await button(page, 'Вершина ' + n).click();
  await expect(field(page, 'X')).toHaveValue(tr(x));
  await expect(field(page, 'Y')).toHaveValue(tr(y));
  await button(page, 'Назад до об’єкта').click();
}

test('rectangle, side length, vertex editing, figures, undo and redo', async ({ page, request }) => {
  await page.route('**/api/yards{,?*}', (route) =>
    route.request().method() === 'GET' ? route.fulfill({ json: { items: [], nextAfter: null } }) : route.continue(),
  );
  await page.goto('/yards');
  await button(page, 'Створити двір').click();
  await field(page, 'Назва двору').fill(unique('Прямокутний двір'));
  await button(page, 'Прямокутник').click();
  await field(page, 'Ширина, м').fill('30');
  await field(page, 'Глибина, м').fill('20');
  await button(page, 'Створити прямокутник').click();
  await expect(area(page)).toHaveText(tr('600 м²'));
  await expect(perimeter(page)).toHaveText(tr('100 м'));

  await button(page, 'Сторона 1').click();
  await fill(page, 'Довжина сторони', 34);
  await button(page, 'Назад до об’єкта').click();
  await expect(area(page)).toHaveText(tr('680 м²'));
  await expect(perimeter(page)).toHaveText(tr('108 м'));

  // The longer side reaches under the properties panel until the view is fitted again.
  await button(page, 'Вмістити у вікно').click();
  // The figures follow the pointer before it is released.
  const handle = page.getByTestId('vertex-2');
  const from = await centre(handle);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 40, from.y + 30, { steps: 8 });
  await expect(area(page)).not.toHaveText(tr('680 м²'));
  await page.mouse.move(from.x + 80, from.y + 60, { steps: 8 });
  await page.mouse.up();
  const draggedArea = await area(page).textContent();

  // The whole drag is one step.
  await button(page, 'Скасувати').click();
  await expect(area(page)).toHaveText(tr('680 м²'));
  await expect(perimeter(page)).toHaveText(tr('108 м'));
  await button(page, 'Повторити').click();
  await expect(area(page)).toHaveText(draggedArea!);
  await button(page, 'Скасувати').click();
  await expect(area(page)).toHaveText(tr('680 м²'));

  await button(page, 'Сторона 3').click();
  await button(page, 'Додати вершину').click();
  await expect(page.getByTestId(/^vertex-/)).toHaveCount(5);
  await fill(page, 'Y', 26);
  await button(page, 'Назад до об’єкта').click();
  // A 34 by 6 triangle on top of the rectangle.
  await expect(area(page)).toHaveText(tr('782 м²'));
  await button(page, 'Скасувати').click();
  await expect(area(page)).toHaveText(tr('680 м²'));
  await button(page, 'Повторити').click();
  await expect(area(page)).toHaveText(tr('782 м²'));

  await button(page, 'Вершина 4').click();
  await button(page, 'Видалити вершину').click();
  await expect(page.getByTestId(/^vertex-/)).toHaveCount(4);
  await expect(area(page)).toHaveText(tr('680 м²'));

  await button(page, 'Вершина 3').click();
  await fill(page, 'X', 36.25);
  await fill(page, 'Y', 21.5);
  await button(page, 'Назад до об’єкта').click();
  await expectVertex(page, 3, '36,25', '21,5');
  await button(page, 'Скасувати').click();
  await expectVertex(page, 3, '36,25', '20');
  await button(page, 'Повторити').click();

  const id = await save(page);
  expect((await stored(request, id)).document.yard.boundary.vertices).toEqual([
    { x: 0, y: 0 },
    { x: 34, y: 0 },
    { x: 36.25, y: 21.5 },
    { x: 0, y: 20 },
  ]);
});

test('zoom, pan and fit move the view and leave the yard alone', async ({ page, request }) => {
  const yard = await createViaApi(request, invented('Двір для огляду', rect(30, 20)));
  await open(page, yard);
  const first = page.getByTestId('vertex-0');
  const fitted = await mapper(page, rect(30, 20));
  const corner = fitted.at({ x: 0, y: 0 });

  await button(page, 'Збільшити').click();
  await expect.poll(async () => (await mapper(page, rect(30, 20))).scale / fitted.scale).toBeCloseTo(1.25, 2);
  await button(page, 'Зменшити').click();
  await expect.poll(async () => (await mapper(page, rect(30, 20))).scale / fitted.scale).toBeCloseTo(1, 2);

  const middle = fitted.at({ x: 15, y: 10 });
  await page.mouse.move(middle.x, middle.y);
  await page.mouse.wheel(0, -200);
  await expect.poll(async () => (await mapper(page, rect(30, 20))).scale / fitted.scale).toBeGreaterThan(1.3);

  await button(page, 'Переміщати карту').click();
  const start = await centre(first);
  await drag(page, middle, { x: middle.x + 90, y: middle.y + 50 });
  await expect.poll(async () => Math.round((await centre(first)).x - start.x)).toBe(90);
  await expect.poll(async () => Math.round((await centre(first)).y - start.y)).toBe(50);

  await button(page, 'Вмістити у вікно').click();
  await expect.poll(async () => Math.round((await centre(first)).x - corner.x)).toBe(0);
  await expect.poll(async () => Math.round((await centre(first)).y - corner.y)).toBe(0);
  await expect(button(page, 'Зберегти')).toBeDisabled();
  expect((await stored(request, yard.id)).revision).toBe(1);
});

test('a dragged vertex lands on the grid step only while snapping is on', async ({ page, request }) => {
  const yard = await createViaApi(request, invented('Двір із сіткою', rect(30, 20)));
  await open(page, yard);
  const magnet = button(page, 'Прив’язка до сітки');
  await expect(magnet).toHaveText(/^[\d.,]+ (м|m)$/);
  const step = Number((await magnet.textContent())!.replace(/ [мm]$/, '').replace(',', '.'));
  // Distance from a coordinate to the grid, in steps.
  const offGrid = (value: number) => Math.abs(value / step - Math.round(value / step));
  const { scale } = await mapper(page, rect(30, 20));
  // Aim between grid lines, so that only snapping can put the vertex on one.
  const pull = async () => {
    const from = await centre(page.getByTestId('vertex-2'));
    await drag(page, from, { x: from.x + 7.3 * step * scale, y: from.y + 5.3 * step * scale });
  };
  const vertex = async () => {
    const id = await save(page);
    return (await stored(request, id)).document.yard.boundary.vertices[2]!;
  };

  await pull();
  const snapped = await vertex();
  expect(snapped.x).toBeGreaterThan(30);
  expect(offGrid(snapped.x)).toBeLessThan(1e-6);
  expect(offGrid(snapped.y)).toBeLessThan(1e-6);

  await magnet.click();
  await expect(magnet).toHaveText(tr('Вимк.'));
  await expect(magnet).toHaveAttribute('aria-pressed', 'false');
  await pull();
  const free = await vertex();
  expect(offGrid(free.x)).toBeGreaterThan(0.1);
  expect(offGrid(free.y)).toBeGreaterThan(0.1);
});
