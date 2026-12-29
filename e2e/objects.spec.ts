import type { Page } from '@playwright/test';
import type { Point } from '../packages/yard/src/model.ts';
import {
  button,
  createViaApi,
  drag,
  expect,
  fill,
  field,
  yardName,
  invented,
  mapper,
  open,
  rect,
  save,
  status,
  stored,
  test,
  tr,
} from './support.ts';

async function tool(page: Page, group: string, kind: string) {
  await button(page, group).click();
  await page
    .getByRole('dialog', { name: tr(group) })
    .getByRole('button', { name: tr(kind), exact: true })
    .click();
}
async function choose(page: Page, name: string) {
  await button(page, 'Об’єкти').click();
  await button(page, name).click();
}
const box = (x: number, y: number, width: number, depth: number): Point[] => [
  { x, y },
  { x: x + width, y },
  { x: x + width, y: y + depth },
  { x, y: y + depth },
];

test('add, move, resize and delete yard objects, then reload them', async ({ page, request }) => {
  const outline = rect(40, 30);
  const yard = await createViaApi(request, invented('Двір з об’єктами', outline));
  await open(page, yard);
  const { at } = await mapper(page, outline);
  const click = async (x: number, y: number) => {
    const p = at({ x, y });
    await page.mouse.click(p.x, p.y);
  };
  const count = (n: number) => expect(page.getByTestId(/^object-/)).toHaveCount(n);

  await tool(page, 'Проїзди', 'В’їзд');
  await click(10, 0);
  await count(1);
  await tool(page, 'Проїзди', 'Виїзд');
  await click(30, 30);
  await count(2);
  await tool(page, 'Огорожі й шлагбауми', 'Огорожа');
  await click(4, 26);
  await click(16, 26);
  await button(page, 'Готово').click();
  await count(3);
  await tool(page, 'Перешкоди', 'Будівля');
  await click(10, 8);
  await count(4);
  await tool(page, 'Зони паркування', 'Паркування дозволено');
  await click(26, 8);
  await count(5);
  await tool(page, 'Зони паркування', 'Паркування заборонено');
  await click(26, 18);
  await count(6);

  // The building moves with the pointer, everything else through its fields.
  await choose(page, 'Будівля 1');
  await drag(page, at({ x: 10, y: 8 }), at({ x: 12, y: 10 }));
  await fill(page, 'Ширина', 10);
  await fill(page, 'Глибина', 7);

  await choose(page, 'В’їзд 1');
  await fill(page, 'X', 15);
  await fill(page, 'Ширина проїзду', 6);
  await choose(page, 'Огорожа 1');
  await fill(page, 'Y', 24);
  await fill(page, 'X', 12);
  await choose(page, 'Паркування дозволено 1');
  await fill(page, 'X', 22);
  await fill(page, 'Ширина', 8);
  await choose(page, 'Паркування заборонено 2');
  await fill(page, 'Y', 15);
  await fill(page, 'Глибина', 5);
  await choose(page, 'Виїзд 2');
  await button(page, 'Видалити об’єкт').click();
  await count(5);
  await button(page, 'Скасувати').click();
  await count(6);
  await button(page, 'Повторити').click();
  await count(5);

  const id = await save(page);
  const saved = (await stored(request, id)).document.yard;
  const rest = ({ id: _, ...object }: { id: string }) => object;
  expect(saved.boundary.vertices).toEqual(outline);
  expect(saved.entrances.map(rest)).toEqual([{ kind: 'entry', start: { x: 12, y: 0 }, end: { x: 18, y: 0 } }]);
  expect(saved.barriers.map(rest)).toEqual([
    {
      kind: 'fence',
      path: [
        { x: 12, y: 24 },
        { x: 24, y: 24 },
      ],
    },
  ]);
  // The building started as 8 x 6 around (10, 8) and was dragged by (2, 2).
  expect(saved.obstacles.map(rest)).toEqual([{ kind: 'building', polygon: box(8, 7, 10, 7) }]);
  expect(saved.parkingZones.map(rest)).toEqual([
    { kind: 'allowed', polygon: box(22, 6.5, 8, 3) },
    { kind: 'forbidden', polygon: box(24, 15, 4, 5) },
  ]);

  await page.reload();
  await expect(status(page, 'Збережено')).toBeVisible();
  await count(5);
  for (const object of [...saved.entrances, ...saved.barriers, ...saved.obstacles, ...saved.parkingZones])
    await expect(page.getByTestId('object-' + object.id)).toBeAttached();

  // A reloaded object can still be selected and deleted.
  await choose(page, 'Огорожа 1');
  await button(page, 'Видалити об’єкт').click();
  await save(page);
  expect((await stored(request, id)).document.yard.barriers).toEqual([]);
});

test('blurring a field into a drag keeps the typed edit as a separate undo step', async ({ page, request }) => {
  const document = invented('Двір до зміни');
  document.yard.obstacles.push({ id: 'house', kind: 'building', polygon: box(4, 3, 6, 4) });
  const yard = await createViaApi(request, document);
  await open(page, yard);
  const { at } = await mapper(page, document.yard.boundary.vertices);
  await field(page, 'Назва двору').fill('Двір після зміни');
  await drag(page, at({ x: 7, y: 5 }), at({ x: 9, y: 7 }));
  await expect(yardName(page)).toHaveText('Двір після зміни');
  await expect(field(page, 'X')).toHaveValue('6');
  await button(page, 'Скасувати').click();
  await expect(field(page, 'X')).toHaveValue('4');
  await expect(yardName(page)).toHaveText('Двір після зміни');
  await field(page, 'Підпис').fill('Гараж');
  await drag(page, at({ x: 7, y: 5 }), at({ x: 9, y: 7 }));
  await expect(field(page, 'Підпис')).toHaveValue('Гараж');
  await save(page);
  const saved = (await stored(request, yard.id)).document.yard;
  expect(saved.name).toBe('Двір після зміни');
  expect(saved.obstacles[0]).toMatchObject({ label: 'Гараж', polygon: box(6, 5, 6, 4) });
});

test('a zone label moves away from a car and stays readable under a full row', async ({ page, request }) => {
  const document = invented('Підписи');
  const { yard } = document;
  yard.parkingZones = [
    { id: 'one', kind: 'allowed', polygon: box(2, 2, 12, 8), label: 'Гості' },
    { id: 'full', kind: 'allowed', polygon: box(16, 2, 8, 6), label: 'Мешканці' },
  ];
  const cars = [{ x: 8, y: 6 }, ...[17, 19, 21, 23].map((x) => ({ x, y: 5 }))];
  document.snapshot = {
    schemaVersion: 1,
    yardId: yard.id,
    vehicles: cars.map((_, i) => ({ id: 'car-' + i, length: i ? 6 : 4.4, width: i ? 2 : 1.8 })),
    positions: cars.map((center, i) => ({ vehicleId: 'car-' + i, center, headingDeg: 0 })),
  };
  await open(page, await createViaApi(request, document));

  const label = (text: string) => page.locator('.object-label', { hasText: text });
  await expect(label('Гості')).toHaveAttribute('data-covered', 'false');
  const text = (await label('Гості').boundingBox())!;
  const car = (await page.getByTestId('vehicle-car-0').boundingBox())!;
  const apart =
    text.x + text.width <= car.x ||
    car.x + car.width <= text.x ||
    text.y + text.height <= car.y ||
    car.y + car.height <= text.y;
  expect(apart, 'the label and the car do not overlap').toBe(true);

  await expect(label('Мешканці')).toHaveAttribute('data-covered', 'true');
  // Drawn after the cars, so nothing hides it.
  const order = await label('Мешканці').evaluate(
    (node) =>
      node.compareDocumentPosition(window.document.querySelector('[data-testid="vehicle-car-4"]')!) &
      Node.DOCUMENT_POSITION_PRECEDING,
  );
  expect(order).toBeTruthy();
});
