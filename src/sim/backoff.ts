import type { Policy } from './types';

/** Delay before retry number `retry` (1 is the first retry). */
export function retryDelay(policy: Policy, retry: number, random: () => number): number {
  if (policy.backoff === 'none') return 1;
  const raw = policy.backoff === 'fixed' ? policy.baseDelayMs : policy.baseDelayMs * 2 ** (retry - 1);
  const capped = Math.min(raw, policy.maxDelayMs);
  return Math.max(1, policy.jitter ? random() * capped : capped);
}
