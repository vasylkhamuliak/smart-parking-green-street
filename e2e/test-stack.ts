/** Throws unless the server itself says that it is the throwaway test stack. */
export async function requireTestStack(baseURL: string): Promise<void> {
  const response = await fetch(new URL('/api/health', baseURL));
  const health = (await response.json()) as { environment?: unknown };
  if (health.environment !== 'test') {
    throw new Error(`${baseURL} is not a test environment. Use \`make test-e2e\`.`);
  }
}

/** The yards of the fixture accounts need no review: all are application administrators. */
export const testAccount = { username: 'fixture-admin', password: 'fictional-test-password' };
/** Has no other yards, so no other test can change which of its yards is the latest. */
export const recentAccount = { ...testAccount, username: 'fixture-recent' };
/** Reviews new yards and is a member of no yard. */
export const appAdminAccount = { ...testAccount, username: 'fixture-app-admin' };
