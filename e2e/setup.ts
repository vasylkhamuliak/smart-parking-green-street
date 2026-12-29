import type { FullConfig } from '@playwright/test';
import { requireTestStack } from './test-stack.ts';

/** Runs before the first test, so nothing is written to a stack without the marker. */
export default async function setup(config: FullConfig) {
  await requireTestStack(config.projects[0]!.use.baseURL!);
}
