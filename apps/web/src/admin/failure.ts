/** What to tell the administrator about a failed action. Each value is a message in `admin.error`. */
export function adminFailure(error: unknown) {
  const code = error instanceof Error ? error.message : '';
  switch (code) {
    case 'unauthorized':
    case 'forbidden':
    case 'rate_limited':
    case 'account_conflict':
    case 'not_found':
    case 'invalid_request':
      return code;
    default:
      return 'internal';
  }
}

export type Failure = ReturnType<typeof adminFailure>;
