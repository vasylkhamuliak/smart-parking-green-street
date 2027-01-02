import { useEffect, useState } from 'react';
import type { Account, ApiError } from '@spgs/shared';
import { signInPath } from './return-path';

export async function post(path: string, body: object, method = 'POST') {
  const response = await fetch('/api/' + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const error: ApiError | null = await response.json().catch(() => null);
    throw Error(error?.error.code ?? 'internal');
  }
  return response;
}

export const failure = (error: unknown) => {
  const code = error instanceof Error ? error.message : '';
  switch (code) {
    case 'unauthorized':
    case 'account_conflict':
    case 'invalid_invitation':
    case 'rate_limited':
    case 'forbidden':
    case 'yard_limit':
    case 'yard_pending':
    case 'join_wait':
    case 'join_limit':
    case 'wrong_password':
    case 'not_found':
    case 'invalid_request':
      return code;
    default:
      return 'internal' as const;
  }
};

export const toSignIn = () => location.replace(signInPath());

/** What this tab keeps about other people goes with the session. */
export const forgetSession = () => sessionStorage.clear();

export async function signOut() {
  await post('auth/sign-out', {});
  forgetSession();
  location.replace('/');
}

export function useAccount() {
  const [account, setAccount] = useState<Account | null>();
  const [unavailable, setUnavailable] = useState(false);
  async function load(signal?: AbortSignal) {
    try {
      const response = await fetch('/api/auth/account', { cache: 'no-store', signal: signal ?? null });
      if (!response.ok) throw Error('internal');
      const state: { account: Account | null } = await response.json();
      setAccount(state.account);
      setUnavailable(false);
    } catch {
      if (!signal?.aborted) setUnavailable(true);
    }
  }
  useEffect(() => {
    const abort = new AbortController();
    void load(abort.signal);
    return () => abort.abort();
  }, []);

  return { account, unavailable, reload: () => load() };
}

export function inviteFromHash(hash: string) {
  const token = new URLSearchParams(hash.slice(1)).get('invite');
  return token && /^[\w-]{43}$/.test(token) ? token : '';
}
