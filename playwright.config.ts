import { defineConfig, devices } from '@playwright/test';

// No default on purpose: these tests write yards and must never reach the development stack.
const baseURL = process.env.E2E_BASE_URL;
if (!baseURL) throw new Error('E2E_BASE_URL is not set. Run the tests with `make test-e2e`.');

const desktop = { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };
const phone = {
  ...devices['Desktop Chrome'],
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 1,
  isMobile: true,
  hasTouch: true,
};
// Real phone profiles, each with the engine of its browser: WebKit for Safari. Run with `make test-phones`.
const emulated = [
  { name: 'iphone', use: devices['iPhone 13'], grep: /@phone/ },
  { name: 'android', use: devices['Pixel 7'], grep: /@phone/ },
  {
    name: 'iphone-en',
    use: { ...devices['iPhone 13'], locale: 'en-GB' },
    grep: /@phone/,
    testIgnore: /(languages|recent|security|themes)\.spec\.ts/,
  },
  {
    name: 'android-en',
    use: { ...devices['Pixel 7'], locale: 'en-GB' },
    grep: /@phone/,
    testIgnore: /(languages|recent|security|themes)\.spec\.ts/,
  },
];
// These choose their own language, theme and screen size. recent also runs once only: two runs would share its account.
const own = /(languages|recent|security|themes)\.spec\.ts/;

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/setup.ts',
  outputDir: process.env.E2E_OUTPUT ?? './test-results',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  workers: 4,
  reporter: 'list',
  timeout: 30_000,
  use: { baseURL, locale: 'uk-UA', actionTimeout: 10_000, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: process.env.E2E_PHONES
    ? emulated
    : [
        { name: 'desktop', use: desktop },
        { name: 'phone', use: phone, grep: /@phone/ },
        // English repeats the same screens, so a pull request leaves it out. The languages tests still run there.
        ...(process.env.E2E_QUICK
          ? []
          : [
              { name: 'desktop-en', use: { ...desktop, locale: 'en-GB' }, testIgnore: own },
              { name: 'phone-en', use: { ...phone, locale: 'en-GB' }, grep: /@phone/, testIgnore: own },
            ]),
      ],
});
