// Takes the README screenshots in both themes from the throwaway test stack. The yard is fictional.
// Run it with `make screenshot`.
import { chromium } from '@playwright/test';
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
await browser.close();
