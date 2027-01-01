import en from '../apps/web/src/messages/en.json' with { type: 'json' };
import uk from '../apps/web/src/messages/uk.json' with { type: 'json' };
import { button, chooseLanguage, createViaApi, expect, invented, open, rect, test } from './support.ts';

const attack = `<img src="data:," onerror="window.hacked=1"><script>window.hacked=1</script>`;
const hacked = () => 'hacked' in window;

test('pages and API answers have security headers', async ({ page, request }) => {
  const nonces = new Set<string>();
  for (const path of ['/', '/', '/yards/nope/nothing']) {
    const headers = (await request.get(path)).headers();
    const policy = headers['content-security-policy']!;
    expect(policy).toContain("default-src 'none'");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).not.toContain('unsafe');
    nonces.add(/'nonce-([^']+)'/.exec(policy)![1]!);
    expect(headers['x-powered-by']).toBeUndefined();
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['x-frame-options']).toBe('DENY');
    expect(headers['referrer-policy']).toBe('same-origin');
  }
  expect(nonces.size, 'every response has a new nonce').toBe(3);
  const api = (await request.get('/api/yards')).headers();
  expect(api['content-security-policy']).toContain("default-src 'none'");
  expect(api['cache-control']).toBe('no-store');

  await page.goto('/?home');
  const file = await page.locator('script[src*="/_next/static/"]').first().getAttribute('src');
  expect((await request.get(file!)).headers()['x-content-type-options']).toBe('nosniff');
});

test.describe('an unknown address', () => {
  test.use({ allowedErrors: [/404/], colorScheme: 'dark' });
  test('shows our own page, and the policy blocks nothing on it', async ({ page }) => {
    // The start page opens the last saved yard, and other tests save yards at the same time.
    await page.route('**/api/yards{,?*}', (route) => route.fulfill({ json: { items: [], nextAfter: null } }));
    expect((await page.goto('/nothing/here'))!.status()).toBe(404);
    await expect(page.getByRole('heading', { name: uk.notFound.title })).toBeVisible();
    await button(page, uk.header.light).click();
    await chooseLanguage(page, 'English');
    await page.getByRole('link', { name: en.notFound.back }).click();
    await expect(page).toHaveURL('/');
  });
});

test.describe('a script that got into the page', () => {
  test.use({ allowedErrors: [/Content Security Policy/] });
  test('does not run', async ({ page }) => {
    await page.goto('/?home');
    await expect(page.locator('main')).toBeVisible();
    await page.evaluate((html) => {
      document.body.insertAdjacentHTML('beforeend', html);
      const script = document.createElement('div');
      script.innerHTML = '<a href="javascript:window.hacked=1">x</a>';
      document.body.append(script);
      script.querySelector('a')!.click();
    }, attack);
    await page.waitForLoadState('networkidle');
    expect(await page.evaluate(hacked)).toBe(false);
  });
});

test('names from a stored yard and an imported plan stay text', async ({ page, request }) => {
  const document = invented('Двір', rect(30, 20));
  document.yard.name = attack;
  document.yard.obstacles = [{ id: 'o1', kind: 'building', label: attack, polygon: rect(12, 8) }];
  const record = await createViaApi(request, document);
  await open(page, record);
  await expect(page.locator('img, main script')).toHaveCount(0);
  await button(page, uk.inspector.objects).click();
  await expect(page.getByText(attack).first()).toBeVisible();

  await page.locator('input[type=file]').setInputFiles({
    name: 'plan.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ yard: { ...document.yard, id: crypto.randomUUID() } })),
  });
  await expect(button(page, 'Двори')).toHaveText(attack);
  await expect(page.locator('img, main script')).toHaveCount(0);
  expect(await page.evaluate(hacked)).toBe(false);
});
