import type { Result, Scenario } from './types';

export type Outcome = 'healthy' | 'recovered' | 'stuck' | 'overloaded';

export interface Verdict {
  outcome: Outcome;
  /** Seconds after the slowdown ended until success rate was back. Null if it never was. */
  recoveryS: number | null;
  /** Attempts sent per request: 1 means no retries. */
  amplification: number;
  successPct: number;
}

/** A second counts as healthy when this share of new requests succeeds. */
const HEALTHY = 0.9;
/** Seconds in a row needed to call it recovered. */
const STREAK = 5;

export function analyze(result: Result, scenario: Scenario): Verdict {
  const { buckets, totals } = result;
  const { startS, lengthS } = scenario.slowdown;
  // Success and arrivals are compared over a short window to smooth out noise.
  const healthy = (i: number): boolean => {
    let ok = 0;
    let all = 0;
    for (let j = Math.max(0, i - 2); j <= i; j++) {
      ok += buckets[j]!.succeeded;
      all += buckets[j]!.requests;
    }
    return all === 0 || ok / all >= HEALTHY;
  };
  const firstStreak = (from: number): number | null => {
    let run = 0;
    for (let i = from; i < buckets.length; i++) {
      run = healthy(i) ? run + 1 : 0;
      if (run === STREAK) return i - STREAK + 1;
    }
    return null;
  };

  const before = buckets.slice(2, startS);
  const baseOk = before.reduce((n, b) => n + b.succeeded, 0);
  const baseAll = before.reduce((n, b) => n + b.requests, 0);
  const overloaded = baseAll > 0 && baseOk / baseAll < HEALTHY;

  const end = Math.min(buckets.length, startS + lengthS);
  const hurt = buckets.slice(startS).some((_, i) => !healthy(startS + i));
  const back = firstStreak(end);

  let outcome: Outcome;
  let recoveryS: number | null = null;
  if (overloaded) outcome = 'overloaded';
  else if (!hurt) {
    outcome = 'healthy';
    recoveryS = 0;
  } else if (back === null) outcome = 'stuck';
  else {
    outcome = 'recovered';
    recoveryS = back - end;
  }

  return {
    outcome,
    recoveryS,
    amplification: totals.requests ? totals.attempts / totals.requests : 1,
    successPct: totals.requests ? Math.min(100, (100 * totals.succeeded) / totals.requests) : 100,
  };
}
