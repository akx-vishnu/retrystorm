import type { Policy, Scenario } from './types';

export const DEFAULT_SCENARIO: Scenario = {
  requestsPerSecond: 80,
  workers: 10,
  serviceMs: 100,
  timeoutMs: 1000,
  durationS: 90,
  slowdown: { startS: 15, lengthS: 10, factor: 3 },
};

export const NAIVE: Policy = {
  maxAttempts: 4,
  backoff: 'none',
  baseDelayMs: 200,
  maxDelayMs: 5000,
  jitter: false,
  retryBudgetPct: 0,
  circuitBreaker: false,
  maxQueue: 2000,
  dropExpired: false,
};

export const RESILIENT: Policy = {
  maxAttempts: 3,
  backoff: 'exponential',
  baseDelayMs: 200,
  maxDelayMs: 5000,
  jitter: true,
  retryBudgetPct: 10,
  circuitBreaker: false,
  maxQueue: 50,
  dropExpired: true,
};

export interface Preset {
  name: string;
  note: string;
  scenario: Scenario;
  a: Policy;
  b: Policy;
}

export const PRESETS: Preset[] = [
  {
    name: 'The classic storm',
    note: 'A: instant retries into an unbounded queue. B: backoff, a retry budget and load shedding.',
    scenario: DEFAULT_SCENARIO,
    a: NAIVE,
    b: RESILIENT,
  },
  {
    name: 'Backoff is not enough',
    note: 'A: exponential backoff with jitter, nothing else. B: the same plus a bounded queue.',
    scenario: DEFAULT_SCENARIO,
    a: { ...NAIVE, backoff: 'exponential', jitter: true },
    b: { ...NAIVE, backoff: 'exponential', jitter: true, maxQueue: 50, dropExpired: true },
  },
  {
    name: 'No retries at all',
    note: 'A: one try each, unbounded queue. B: three tries with a budget and load shedding.',
    scenario: DEFAULT_SCENARIO,
    a: { ...NAIVE, maxAttempts: 1 },
    b: RESILIENT,
  },
  {
    name: 'Circuit breaker',
    note: 'A: instant retries. B: the same retries behind a circuit breaker.',
    scenario: DEFAULT_SCENARIO,
    a: NAIVE,
    b: { ...NAIVE, circuitBreaker: true },
  },
];
