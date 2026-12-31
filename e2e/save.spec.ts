import type { Page } from '@playwright/test';
import {
  button,
  createViaApi,
  expect,
  field,
  fill,
  invented,
  open,
  save,
  saveViaApi,
  status,
  stored,
  test,
  unique,
  yardName,
  tr,
} from './support.ts';

async function moveVertex(page: Page, n: number, x: number, y: number) {
  await button(page, 'Вершина ' + n).click();
  await fill(page, 'X', x);
  await fill(page, 'Y', y);
  await button(page, 'Назад до об’єкта').click();
}
const failure = (page: Page) => page.getByRole('main').getByRole('alert');

test('a self-intersecting outline is not saved until it is fixed', async ({ page, request }) => {
  const yard = await createViaApi(request, invented('Двір із перетином'));
  await open(page, yard);
  const writes: string[] = [];
  page.on('request', (r) => {
    if (r.method() === 'PUT') writes.push(r.url());
  });

  await moveVertex(page, 2, 15, 30);
  await expect(button(page, 'Зберегти')).toBeDisabled();
  await page.keyboard.press('ControlOrMeta+s');
  const dialog = page.getByRole('dialog', { name: tr('Виправте перед збереженням') });
  await expect(dialog).toContainText(tr('Сторони перетинаються. Перемістіть вершину.'));
  await dialog.getByRole('button', { name: tr('Закрити') }).click();
  expect(writes).toEqual([]);

  await moveVertex(page, 2, 32, 0);
  await expect(page.getByTestId('notices')).toHaveCount(0);
  await save(page);
  const record = await stored(request, yard.id);
  expect(record.revision).toBe(2);
  expect(record.document.yard.boundary.vertices[1]).toEqual({ x: 32, y: 0 });
});

test.describe('a newer revision saved elsewhere', () => {
  test.use({ allowedErrors: [/status of 409/] });

  async function conflict(page: Page, request: Parameters<typeof createViaApi>[0]) {
    const yard = await createViaApi(request, invented('Спільний двір'));
    await open(page, yard);
    const mine = unique('Моя назва');
    await fill(page, 'Назва двору', mine);
    const theirs = unique('Чужа назва');
    const other = await saveViaApi(request, yard, (d) => {
      d.yard.name = theirs;
    });
    await button(page, 'Зберегти').click();
    await expect(failure(page)).toContainText(
      tr('На сервері вже є новіша версія двору. Якщо завантажити її, локальні зміни буде втрачено.'),
    );
    await expect(button(page, 'Завантажити новішу версію')).toBeVisible();
    await expect(button(page, 'Перезаписати')).toBeVisible();
    // Until a choice is made both versions are intact.
    await expect(field(page, 'Назва двору')).toHaveValue(mine);
    await expect(status(page, 'Не збережено')).toBeVisible();
    expect((await stored(request, yard.id)).document).toEqual(other.document);
    return { yard, other, mine, theirs };
  }

  test('loading it shows that version and writes nothing', async ({ page, request }) => {
    const { yard, theirs } = await conflict(page, request);
    await button(page, 'Завантажити новішу версію').click();
    await expect(field(page, 'Назва двору')).toHaveValue(theirs);
    await expect(yardName(page)).toHaveText(theirs);
    await expect(status(page, 'Збережено')).toBeVisible();
    await expect(failure(page)).toHaveCount(0);
    expect((await stored(request, yard.id)).revision).toBe(2);
  });

  test('overwriting it saves the local edits as the next revision', async ({ page, request }) => {
    const { yard, mine } = await conflict(page, request);
    await button(page, 'Перезаписати').click();
    await expect(status(page, 'Збережено')).toBeVisible();
    await expect(field(page, 'Назва двору')).toHaveValue(mine);
    const record = await stored(request, yard.id);
    expect(record.revision).toBe(3);
    expect(record.document.yard.name).toBe(mine);
  });

  test('overwriting asks again when yet another revision appeared', async ({ page, request }) => {
    const { yard, other, mine } = await conflict(page, request);
    const newest = await saveViaApi(request, other, (d) => {
      d.yard.name = unique('Ще новіша назва');
    });
    await button(page, 'Перезаписати').click();
    await expect(failure(page)).toContainText(
      tr('На сервері вже є новіша версія двору. Якщо завантажити її, локальні зміни буде втрачено.'),
    );
    await expect(field(page, 'Назва двору')).toHaveValue(mine);
    expect((await stored(request, yard.id)).document).toEqual(newest.document);
  });
});

test.describe('a network failure during save', () => {
  test.use({ allowedErrors: [/net::ERR_FAILED/] });

  test('keeps the edits and retrying saves them', async ({ page, request }) => {
    const yard = await createViaApi(request, invented('Двір без мережі'));
    await open(page, yard);
    const name = unique('Назва без мережі');
    await fill(page, 'Назва двору', name);

    const url = '**/api/yards/' + yard.id;
    await page.route(url, (route) => route.abort());
    await button(page, 'Зберегти').click();
    await expect(failure(page)).toContainText(tr('Не вдалося зберегти. Перевірте з’єднання.'));
    await expect(status(page, 'Не збережено')).toBeVisible();
    await expect(field(page, 'Назва двору')).toHaveValue(name);
    expect((await stored(request, yard.id)).revision).toBe(1);

    await page.unroute(url);
    await button(page, 'Спробувати ще раз').click();
    await expect(status(page, 'Збережено')).toBeVisible();
    await expect(failure(page)).toHaveCount(0);
    const record = await stored(request, yard.id);
    expect(record.revision).toBe(2);
    expect(record.document.yard.name).toBe(name);
  });
});

test.describe('a write succeeds but its response is lost', () => {
  test.use({ allowedErrors: [/net::ERR_FAILED|status of 409/] });

  async function dropResponse(page: Page, url: string) {
    await page.route(
      url,
      async (route) => {
        const result = await route.fetch();
        expect(result.ok()).toBe(true);
        await route.abort();
      },
      { times: 1 },
    );
    await button(page, 'Зберегти').click();
    await expect(status(page, 'Не збережено')).toBeVisible();
  }

  test('repeating POST does not create a second yard', async ({ page, request }) => {
    const name = unique('Втрачена відповідь створення');
    const existing = await createViaApi(request, invented('Початковий двір'));
    await open(page, existing);
    await yardName(page).click();
    await button(page, 'Створити двір').click();
    await page
      .getByRole('dialog')
      .getByRole('textbox', { name: tr('Назва двору') })
      .fill(name);
    await button(page, 'Прямокутник').click();
    await button(page, 'Створити прямокутник').click();
    await dropResponse(page, '**/api/yards');
    await button(page, 'Спробувати ще раз').click();
    await expect(status(page, 'Збережено')).toBeVisible();
    const { items: list }: { items: { name: string; id: string; revision: number }[] } = await (
      await request.get('/api/yards?recent=1&limit=100')
    ).json();
    const matching = list.filter((item) => item.name === name);
    expect(matching).toHaveLength(1);
    expect(matching[0]!.revision).toBe(1);
    await expect(page).toHaveURL(`/yards/${matching[0]!.id}/edit`);
  });

  test('retry after a lost PUT saves newer edits without asking to overwrite', async ({ page, request }) => {
    const yard = await createViaApi(request, invented('Втрачена відповідь оновлення'));
    await open(page, yard);
    await fill(page, 'Назва двору', 'Збережена назва');
    await dropResponse(page, '**/api/yards/' + yard.id);
    await fill(page, 'Назва двору', 'Новіші локальні зміни');
    await button(page, 'Спробувати ще раз').click();
    await expect(status(page, 'Збережено')).toBeVisible();
    await expect(failure(page)).toHaveCount(0);
    const current = await stored(request, yard.id);
    expect(current.revision).toBe(3);
    expect(current.document.yard.name).toBe('Новіші локальні зміни');
  });
});
