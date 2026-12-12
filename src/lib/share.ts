import { DEFAULT_SCENARIO, NAIVE, RESILIENT } from '../sim/presets';
import type { Policy, Scenario } from '../sim/types';

export interface Setup {
  scenario: Scenario;
  a: Policy;
  b: Policy;
}

export const DEFAULT_SETUP: Setup = { scenario: DEFAULT_SCENARIO, a: NAIVE, b: RESILIENT };

/** Limits keep the simulation fast and the inputs sensible. */
export const LIMITS = {
  requestsPerSecond: [1, 500],
  workers: [1, 200],
  serviceMs: [5, 2000],
  timeoutMs: [50, 10000],
  durationS: [30, 180],
  startS: [5, 60],
  lengthS: [1, 60],
  factor: [1, 20],
  maxAttempts: [1, 10],
  baseDelayMs: [10, 5000],
  maxDelayMs: [100, 30000],
  retryBudgetPct: [0, 100],
  maxQueue: [0, 5000],
} as const;

const clamp = (value: unknown, [min, max]: readonly [number, number], fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

const record = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

const flag = (value: unknown, fallback: boolean): boolean => (typeof value === 'boolean' ? value : fallback);

export function sanitizeScenario(input: unknown, base: Scenario = DEFAULT_SCENARIO): Scenario {
  const s = record(input);
  const slow = record(s.slowdown);
  return {
    requestsPerSecond: clamp(s.requestsPerSecond, LIMITS.requestsPerSecond, base.requestsPerSecond),
    workers: Math.round(clamp(s.workers, LIMITS.workers, base.workers)),
    serviceMs: clamp(s.serviceMs, LIMITS.serviceMs, base.serviceMs),
    timeoutMs: clamp(s.timeoutMs, LIMITS.timeoutMs, base.timeoutMs),
    durationS: Math.round(clamp(s.durationS, LIMITS.durationS, base.durationS)),
    slowdown: {
      startS: Math.round(clamp(slow.startS, LIMITS.startS, base.slowdown.startS)),
      lengthS: Math.round(clamp(slow.lengthS, LIMITS.lengthS, base.slowdown.lengthS)),
      factor: clamp(slow.factor, LIMITS.factor, base.slowdown.factor),
    },
  };
}

export function sanitizePolicy(input: unknown, base: Policy): Policy {
  const p = record(input);
  return {
    maxAttempts: Math.round(clamp(p.maxAttempts, LIMITS.maxAttempts, base.maxAttempts)),
    backoff: p.backoff === 'none' || p.backoff === 'fixed' || p.backoff === 'exponential' ? p.backoff : base.backoff,
    baseDelayMs: clamp(p.baseDelayMs, LIMITS.baseDelayMs, base.baseDelayMs),
    maxDelayMs: clamp(p.maxDelayMs, LIMITS.maxDelayMs, base.maxDelayMs),
    jitter: flag(p.jitter, base.jitter),
    retryBudgetPct: clamp(p.retryBudgetPct, LIMITS.retryBudgetPct, base.retryBudgetPct),
    circuitBreaker: flag(p.circuitBreaker, base.circuitBreaker),
    maxQueue: Math.round(clamp(p.maxQueue, LIMITS.maxQueue, base.maxQueue)),
    dropExpired: flag(p.dropExpired, base.dropExpired),
  };
}

export const encodeSetup = (setup: Setup): string => `#s=${encodeURIComponent(JSON.stringify(setup))}`;

/** Returns null when the hash carries no setup, throws when it carries a broken one. */
export function decodeSetup(hash: string): Setup | null {
  if (!hash.startsWith('#s=')) return null;
  const data = record(JSON.parse(decodeURIComponent(hash.slice(3))));
  if (!data.scenario || !data.a || !data.b) throw new Error('The link is missing part of the setup.');
  return {
    scenario: sanitizeScenario(data.scenario),
    a: sanitizePolicy(data.a, DEFAULT_SETUP.a),
    b: sanitizePolicy(data.b, DEFAULT_SETUP.b),
  };
}
