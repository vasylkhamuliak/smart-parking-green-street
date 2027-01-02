import { RequestError } from './errors.ts';

/** How often one account may do something in a minute. One window for all, so the map holds one minute at most. */
export class Budget {
  private windowEnds = 0;
  private readonly used = new Map<string, number>();

  constructor(private readonly limit: number) {}

  spend(accountId: string): void {
    const now = Date.now();
    if (now >= this.windowEnds) {
      this.windowEnds = now + 60_000;
      this.used.clear();
    }
    const count = (this.used.get(accountId) ?? 0) + 1;
    if (count > this.limit) throw new RequestError(429, 'rate_limited', 'Try again in a minute');
    this.used.set(accountId, count);
  }
}
