import { request, type FullConfig } from '@playwright/test';
import { requireTestStack, testAccount } from './test-stack.ts';

/** Runs before the first test, so nothing is written to a stack without the marker. */
export default async function setup(config: FullConfig) {
  const baseURL = config.projects[0]!.use.baseURL!;
  await requireTestStack(baseURL);
  const client = await request.newContext({ baseURL });
  try {
    const result = await client.post('/api/auth/sign-in', { headers: { Origin: baseURL }, data: testAccount });
    if (!result.ok()) throw new Error('Could not sign in to the disposable test stack: ' + result.status());
    process.env.SPGS_TEST_STORAGE = JSON.stringify(await client.storageState());
  } finally {
    await client.dispose();
  }
}
