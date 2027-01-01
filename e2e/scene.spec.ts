import demo from '../packages/yard/fixtures/valid/demo.json' with { type: 'json' };
import scene from '../packages/yard/fixtures/scene/demo.json' with { type: 'json' };
import type { YardDocument } from '../packages/yard/src/model.ts';
import { button, createViaApi, expect, test, tr, unique } from './support.ts';

const yardDocument = (): YardDocument => {
  const { yard } = structuredClone(demo) as YardDocument;
  return { yard: { ...yard, id: crypto.randomUUID(), name: unique('Двір з виглядом') } };
};
const file = (name: string, content: unknown) => ({
  name,
  mimeType: 'application/json',
  buffer: Buffer.from(typeof content === 'string' ? content : JSON.stringify(content)),
});

test('an administrator imports a scene, previews it, keeps it and downloads it', async ({ page, request }) => {
  const yard = await createViaApi(request, yardDocument());
  await page.goto(`/yards/${yard.id}/edit`);
  await button(page, 'Оформлення двору').click();
  const dialog = page.getByRole('dialog', { name: tr('Оформлення двору') });
  const input = dialog.getByLabel(tr('Імпортувати JSON'));
  await input.setInputFiles(file('broken.json', '{'));
  await expect(dialog.getByRole('alert')).toHaveText(tr('Це не файл JSON.'));
  await input.setInputFiles(file('lava.json', { ...scene, ground: 'lava' }));
  await expect(dialog.getByRole('alert')).toContainText('ground');
  await input.setInputFiles(file('scene.json', scene));
  await expect(dialog).toHaveCount(0);
  await button(page, 'Зберегти вигляд').click();
  await expect(button(page, 'Зберегти вигляд')).toHaveCount(0);

  await button(page, 'Оформлення двору').click();
  const download = page.waitForEvent('download');
  await dialog.getByRole('button', { name: tr('Завантажити опис') }).click();
  expect((await download).suggestedFilename()).toBe('yard-scene.json');

  // The parking map draws the same surfaces and trees.
  await page.goto(`/yards/${yard.id}`);
  await expect(page.locator('.scene-crown')).toHaveCount(scene.trees.length);

  await page.goto(`/yards/${yard.id}/edit`);
  await button(page, 'Оформлення двору').click();
  await dialog.getByRole('button', { name: tr('Прибрати опис') }).click();
  await expect(dialog.getByRole('button', { name: tr('Прибрати опис') })).toHaveCount(0);
  await page.goto(`/yards/${yard.id}`);
  await expect(page.locator('.parking-summary')).toBeVisible();
  await expect(page.locator('.scene-crown')).toHaveCount(0);
});

test('without WebGL the plan stays and says why', async ({ page }) => {
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, options?: unknown) {
      return kind === 'webgl2' ? null : real.call(this, kind, options);
    } as typeof real;
  });
  await page.goto('/demo');
  await button(page, '3D').click();
  await expect(page.getByRole('status').filter({ hasText: tr('WebGL 2 недоступний. Залишаємо план.') })).toBeVisible();
  await expect(page.locator('.scene-wrap')).toHaveCount(0);
  await expect(button(page, 'План')).toHaveAttribute('aria-pressed', 'true');
});

test('a photo is laid under the plan and scaled by two points', async ({ page, request }) => {
  const yard = await createViaApi(request, yardDocument());
  await page.goto(`/yards/${yard.id}/edit`);
  await button(page, 'Оформлення двору').click();
  const dialog = page.getByRole('dialog', { name: tr('Оформлення двору') });
  const picture = await page.screenshot({ type: 'png' });
  await dialog.getByLabel(tr('Додати фото')).setInputFiles({ name: 'top.png', mimeType: 'image/png', buffer: picture });
  await expect(page.locator('.underlay')).toBeAttached();
  const before = await page.locator('.underlay').getAttribute('transform');
  await dialog.getByRole('button', { name: tr('Задати масштаб') }).click();
  const target = page.getByTestId('measure');
  await target.click({ position: { x: 200, y: 200 } });
  await target.click({ position: { x: 300, y: 200 } });
  await page.getByLabel(tr('Відстань у метрах')).fill('10');
  await button(page, 'Застосувати').click();
  await expect(page.locator('.underlay')).not.toHaveAttribute('transform', before!);
});

test('a place for a car is chosen by a tap on the 3D view, and turning the view chooses nothing @phone', async ({
  page,
}, { project }) => {
  test.skip(project.name.endsWith('-en'), 'The language does not change the 3D view, and it is slow to draw.');
  test.setTimeout(120_000);
  await page.goto('/demo');
  await button(page, '3D').click();
  await expect(page.locator('.scene-wrap[data-ready="true"]')).toBeVisible({ timeout: 60_000 });
  await button(page, 'Поставити вручну').click({ timeout: 60_000 });
  const turn = button(page, 'Повернути праворуч');
  await expect(turn).toBeDisabled();
  const box = (await page.locator('.yard3d').boundingBox())!;
  const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  // The camera takes a moment to arrive, and until then a tap does nothing.
  await page.waitForTimeout(3000);
  await page.mouse.move(middle.x, middle.y);
  await page.mouse.down();
  await page.mouse.move(middle.x + 60, middle.y, { steps: 5 });
  await page.mouse.up();
  await expect(turn).toBeDisabled();
  await expect(async () => {
    await page.mouse.click(middle.x, middle.y);
    await expect(turn).toBeEnabled({ timeout: 2000 });
  }).toPass({ timeout: 60_000 });
});

test('the plan turns into 3D and back @phone', async ({ page }, { project }) => {
  test.skip(project.name.endsWith('-en'), 'The language does not change the 3D view, and it is slow to draw.');
  // Without a graphics card one frame of the yard takes long, more so beside other tests.
  test.setTimeout(120_000);
  await page.goto('/demo');
  await button(page, '3D').click();
  await expect(page.locator('.scene-wrap[data-ready="true"]')).toBeVisible({ timeout: 60_000 });
  // A slow frame holds the click back as well.
  await button(page, 'План').click({ timeout: 60_000 });
  // The camera flies back first.
  await expect(page.locator('.scene-wrap')).toHaveCount(0, { timeout: 30_000 });
});
