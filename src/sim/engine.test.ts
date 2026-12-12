import { describe, expect, it } from 'vitest';
import { analyze } from './analyze';
import { retryDelay } from './backoff';
import { CircuitBreaker } from './breaker';
import { simulate } from './engine';
import { EventQueue } from './heap';
import { DEFAULT_SCENARIO, NAIVE, PRESETS, RESILIENT } from './presets';
import { createRng } from './rng';
import type { Scenario } from './types';

const calm: Scenario = { ...DEFAULT_SCENARIO, slowdown: { startS: 15, lengthS: 10, factor: 1 } };
const run = (scenario: Scenario, policy = NAIVE) => analyze(simulate(scenario, policy), scenario);

describe('EventQueue', () => {
  it('pops in time order and keeps insertion order on ties', () => {
    const q = new EventQueue<string>();
    for (const [t, v] of [[5, 'e'], [1, 'a'], [3, 'b'], [3, 'c'], [4, 'd']] as const) q.push(t, v);
    const out: string[] = [];
    while (q.size) out.push(q.pop()!.value);
    expect(out.join('')).toBe('abcde');
    expect(q.pop()).toBeUndefined();
  });
});

describe('createRng', () => {
  it('repeats for the same seed and stays in [0, 1)', () => {
    const a = createRng(1);
    const b = createRng(1);
    for (let i = 0; i < 100; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });
});

describe('retryDelay', () => {
  const half = () => 0.5;
  it('handles each backoff kind', () => {
    expect(retryDelay(NAIVE, 3, half)).toBe(1);
    expect(retryDelay({ ...NAIVE, backoff: 'fixed' }, 3, half)).toBe(200);
    expect(retryDelay({ ...NAIVE, backoff: 'exponential' }, 3, half)).toBe(800);
  });
  it('caps and jitters', () => {
    expect(retryDelay({ ...NAIVE, backoff: 'exponential' }, 20, half)).toBe(5000);
    expect(retryDelay({ ...NAIVE, backoff: 'fixed', jitter: true }, 1, half)).toBe(100);
  });
});

describe('CircuitBreaker', () => {
  const tripped = () => {
    const breaker = new CircuitBreaker();
    for (let i = 0; i < 20; i++) breaker.record(false, 0);
    return breaker;
  };
  it('stays closed with too few samples', () => {
    const breaker = new CircuitBreaker();
    for (let i = 0; i < 19; i++) breaker.record(false, 0);
    expect(breaker.isOpen).toBe(false);
  });
  it('opens, blocks during cooldown, then probes', () => {
    const breaker = tripped();
    expect(breaker.allow(1000)).toBe(false);
    for (let i = 0; i < 5; i++) expect(breaker.allow(2000)).toBe(true);
    expect(breaker.allow(2000)).toBe(false);
  });
  it('closes after a good probe and reopens after a bad one', () => {
    const good = tripped();
    good.allow(2000);
    good.record(true, 2100);
    expect(good.allow(2100)).toBe(true);
    expect(good.isOpen).toBe(false);
    const bad = tripped();
    bad.allow(2000);
    bad.record(false, 2100);
    expect(bad.isOpen).toBe(true);
  });
});

describe('simulate', () => {
  it('is repeatable', () => {
    expect(simulate(DEFAULT_SCENARIO, NAIVE)).toEqual(simulate(DEFAULT_SCENARIO, NAIVE));
  });
  it('gives both policies the same arrivals', () => {
    const arrivals = (p: typeof NAIVE) => simulate(DEFAULT_SCENARIO, p).buckets.map((b) => b.requests);
    expect(arrivals(NAIVE)).toEqual(arrivals(RESILIENT));
  });
  it('returns one bucket per second with matching totals', () => {
    const result = simulate(DEFAULT_SCENARIO, NAIVE);
    expect(result.buckets).toHaveLength(DEFAULT_SCENARIO.durationS);
    const sum = result.buckets.reduce((n, b) => n + b.requests + b.retries, 0);
    expect(sum).toBe(result.totals.attempts);
  });
  it('never settles more requests than arrived', () => {
    for (const preset of PRESETS) {
      for (const policy of [preset.a, preset.b]) {
        const { totals } = simulate(preset.scenario, policy);
        expect(totals.succeeded + totals.failed).toBeLessThanOrEqual(totals.requests);
        expect(totals.attempts).toBeLessThanOrEqual(totals.requests * policy.maxAttempts);
      }
    }
  });
  it('keeps the queue within its limit', () => {
    const { buckets } = simulate(DEFAULT_SCENARIO, RESILIENT);
    expect(Math.max(...buckets.map((b) => b.queue))).toBeLessThanOrEqual(RESILIENT.maxQueue);
  });
  it('only reports an open breaker when the policy has one', () => {
    const opened = (p: typeof NAIVE) => simulate(DEFAULT_SCENARIO, p).buckets.some((b) => b.breakerOpen);
    expect(opened(NAIVE)).toBe(false);
    expect(opened({ ...NAIVE, circuitBreaker: true })).toBe(true);
  });
  it('holds retries to the budget', () => {
    const { totals } = simulate(DEFAULT_SCENARIO, { ...NAIVE, retryBudgetPct: 10 });
    expect(totals.attempts - totals.requests).toBeLessThanOrEqual(totals.requests * 0.1 + 10);
  });
});

describe('analyze', () => {
  it('reports a calm system as healthy', () => {
    const verdict = run(calm);
    expect(verdict.outcome).toBe('healthy');
    expect(verdict.amplification).toBeLessThan(1.02);
  });
  it('shows the naive policy stuck after the slowdown is over', () => {
    const verdict = run(DEFAULT_SCENARIO);
    expect(verdict.outcome).toBe('stuck');
    expect(verdict.amplification).toBeGreaterThan(2);
    expect(verdict.recoveryS).toBeNull();
  });
  it('shows the resilient policy recovering', () => {
    const verdict = run(DEFAULT_SCENARIO, RESILIENT);
    expect(verdict.outcome).toBe('recovered');
    expect(verdict.recoveryS).toBeLessThan(10);
  });
  it('reaches the same verdicts with other random seeds', () => {
    for (const seed of [1, 2, 3, 99]) {
      expect(analyze(simulate(DEFAULT_SCENARIO, NAIVE, seed), DEFAULT_SCENARIO).outcome).toBe('stuck');
      expect(analyze(simulate(DEFAULT_SCENARIO, RESILIENT, seed), DEFAULT_SCENARIO).outcome).toBe('recovered');
    }
  });
  it('flags a service that is too small before any slowdown', () => {
    expect(run({ ...calm, requestsPerSecond: 200 }).outcome).toBe('overloaded');
  });
});
