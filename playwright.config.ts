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
// Depends on which yard was saved last, so it runs after everything that saves.
const ordered = /recent\.spec\.ts/;
// These choose their own language, theme and screen size.
const own = /(languages|security|themes)\.spec\.ts/;

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/setup.ts',
  outputDir: './test-results',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  workers: 4,
  reporter: 'list',
  timeout: 30_000,
  use: { baseURL, locale: 'uk-UA', actionTimeout: 10_000, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    { name: 'desktop', use: desktop, testIgnore: ordered },
    { name: 'phone', use: phone, grep: /@phone/, testIgnore: ordered },
    { name: 'desktop-en', use: { ...desktop, locale: 'en-GB' }, testIgnore: [ordered, own] },
    { name: 'phone-en', use: { ...phone, locale: 'en-GB' }, grep: /@phone/, testIgnore: [ordered, own] },
    { name: 'recent', use: desktop, testMatch: ordered, dependencies: ['desktop', 'phone', 'desktop-en', 'phone-en'] },
  ],
});
