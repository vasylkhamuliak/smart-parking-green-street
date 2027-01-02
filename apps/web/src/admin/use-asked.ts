import { useState } from 'react';

/**
 * The dialog on the screen. `close` belongs to the dialog it was given to, so a late answer of a closed one leaves
 * the next one open.
 */
export function useAsked<T extends object>() {
  const [asked, setAsked] = useState<{ what: T } | null>(null);
  const ask = (what: T) => setAsked({ what });
  const close = () => setAsked((current) => (current === asked ? null : current));
  return [asked?.what ?? null, ask, close] as const;
}
