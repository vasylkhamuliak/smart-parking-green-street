// Takes the README screenshots in both themes from the throwaway test stack. The yard is fictional.
// Run it with `make screenshot`.
import { chromium } from '@playwright/test';
import scene from '../packages/yard/fixtures/scene/demo.json' with { type: 'json' };
import demo from '../packages/yard/fixtures/valid/demo.json' with { type: 'json' };
import { requireTestStack, testAccount } from '../e2e/test-stack.ts';

const base = process.env.E2E_BASE_URL;
await requireTestStack(base);
const browser = await chromium.launch();
await Promise.all(
  [
    ['light', 'editor'],
    ['dark', 'editor-dark'],
  ].map(async ([colorScheme, file]) => {
    const page = await browser.newPage({ viewport: { width: 1360, height: 850 }, locale: 'en-GB', colorScheme });
    // An empty list shows the start screen, whatever the stack holds. The demo itself is never stored.
    const signedIn = await page.request.post(base + '/api/auth/sign-in', {
      headers: { Origin: base },
      data: testAccount,
    });
    if (!signedIn.ok()) throw new Error('Could not sign in to the test stack');
    await page.route('**/api/yards{,?*}', (route) => route.fulfill({ json: { items: [], nextAfter: null } }));
    await page.goto(base + '/yards');
    await page.getByRole('button', { name: 'Open the demo' }).click();
    await page.getByTestId('vehicle-car-8').click();
    await page.mouse.move(700, 840);
    await page.screenshot({ path: `docs/assets/${file}.png` });
  }),
);
await parkingMap();
await browser.close();

/** The map of the fictional demo yard with cars of invented residents. */
async function parkingMap() {
  const headers = { Origin: base };
  const post = async (context, path, data) => {
    const response = await context.request.post(base + '/api/' + path, { headers, data });
    if (!response.ok()) throw new Error(`${path}: ${response.status()}`);
    return response.json();
  };
  const admin = await browser.newContext({ baseURL: base });
  await post(admin, 'auth/sign-in', testAccount);
  const yard = { ...demo.yard, id: crypto.randomUUID() };
  const { id } = await post(admin, 'yards', { document: { yard } });
  const look = await admin.request.put(`${base}/api/yards/${id}/scene`, { headers, data: { scene } });
  if (!look.ok()) throw new Error(`scene: ${look.status()}`);
  const resident = async (name) => {
    const { token } = await post(admin, `yards/${id}/invitations`, {});
    const context = await browser.newContext({ baseURL: base });
    const account = { name, email: `${crypto.randomUUID()}@example.test`, password: 'fictional-screenshot-password' };
    await post(context, 'auth/join', { token, account });
    return context;
  };
  const park = (context, x, y, carId = null, headingDeg = 180) =>
    post(context, `yards/${id}/parking`, { id: crypto.randomUUID(), carId, x, y, headingDeg });
  const me = await resident('Sample resident');
  const { cars } = await post(me, `yards/${id}/cars`, { label: 'Blue sample', size: 'medium' });
  await park(me, 10.25, 22.7, cars[0].id);
  const neighbours = [await resident('Sample neighbour'), await resident('Another neighbour')];
  for (const [x, y] of [
    [4.25, 3],
    [6.75, 3],
    [11.75, 3],
  ])
    await park(neighbours[0], x, y);
  await park(neighbours[1], 21.75, 3);
  await park(neighbours[1], 45.1, 12.75, null, 270);
  await park(neighbours[1], 21.75, 28.5);
  const state = await me.storageState();
  for (const [colorScheme, file] of [
    ['light', 'parking'],
    ['dark', 'parking-dark'],
  ]) {
    const context = await browser.newContext({
      viewport: { width: 390, height: 780 },
      deviceScaleFactor: 2,
      locale: 'en-GB',
      colorScheme,
      storageState: state,
    });
    const page = await context.newPage();
    await page.goto(`${base}/yards/${id}`);
    await page.locator('.parking-summary strong').waitFor();
    await page.screenshot({ path: `docs/assets/${file}.png` });
  }
}
