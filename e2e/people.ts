import { randomUUID } from 'node:crypto';
import type { APIRequestContext, Browser, BrowserContext } from '@playwright/test';
import { expect, isEnglish, patiently, test } from './support.ts';

export const PASSWORD = 'fictional-person-password';

export interface Person {
  name: string;
  email: string;
  context: BrowserContext;
}

/** A new account without any role, signed in to a browser of its own of the same size. */
export async function person(
  browser: Browser,
  baseURL: string,
  name = 'Людина ' + randomUUID().slice(0, 8),
): Promise<Person> {
  const { viewport, isMobile, hasTouch } = test.info().project.use;
  const email = `person-${randomUUID().slice(0, 12)}@example.test`;
  const context = await browser.newContext({
    baseURL,
    ...(viewport !== undefined && { viewport }),
    ...(isMobile !== undefined && { isMobile }),
    ...(hasTouch !== undefined && { hasTouch }),
    locale: isEnglish() ? 'en-GB' : 'uk-UA',
    storageState: { cookies: [], origins: [] },
  });
  const response = await patiently(() =>
    context.request.post('/api/auth/register', { headers: origin(), data: { name, email, password: PASSWORD } }),
  );
  expect(response.status()).toBe(201);
  return { name, email, context };
}

export const origin = () => ({ Origin: new URL(test.info().project.use.baseURL!).origin });

/** Joins a yard with an invitation of its administrator. */
export async function join(administrator: APIRequestContext, yardId: string, { context }: Person) {
  const invited = await administrator.post(`/api/yards/${yardId}/invitations`, { headers: origin(), data: {} });
  expect(invited.status()).toBe(201);
  const { token } = (await invited.json()) as { token: string };
  const joined = await patiently(() =>
    context.request.post('/api/auth/join', { headers: origin(), data: { token, account: null } }),
  );
  expect(joined.ok()).toBe(true);
}
