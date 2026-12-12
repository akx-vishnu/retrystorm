import { describe, expect, it } from 'vitest';
import { NAIVE, RESILIENT } from '../sim/presets';
import { DEFAULT_SETUP, decodeSetup, encodeSetup, sanitizePolicy, sanitizeScenario } from './share';
import { retrySnippet } from './snippet';

describe('share links', () => {
  it('round-trips a setup', () => {
    expect(decodeSetup(encodeSetup(DEFAULT_SETUP))).toEqual(DEFAULT_SETUP);
  });
  it('ignores other hashes', () => {
    expect(decodeSetup('')).toBeNull();
    expect(decodeSetup('#main')).toBeNull();
  });
  it('rejects broken links', () => {
    expect(() => decodeSetup('#s=%7Bnope')).toThrow();
    expect(() => decodeSetup('#s=%7B%7D')).toThrow(/missing/);
  });
  it('clamps hostile values', () => {
    const scenario = sanitizeScenario({ requestsPerSecond: 1e9, workers: -4, durationS: 'x' });
    expect(scenario.requestsPerSecond).toBe(500);
    expect(scenario.workers).toBe(1);
    expect(scenario.durationS).toBe(90);
    expect(sanitizePolicy({ maxAttempts: 1e6, backoff: 'evil' }, NAIVE)).toMatchObject({ maxAttempts: 10, backoff: 'none' });
  });
});

describe('retrySnippet', () => {
  const build = (code: string) => new Function(code.replace(/export |: string|: Promise<Response>/g, ''));
  it('emits valid JavaScript for every policy shape', () => {
    for (const policy of [NAIVE, RESILIENT, { ...NAIVE, backoff: 'fixed' as const, circuitBreaker: true }]) {
      expect(() => build(retrySnippet(policy, 1000))).not.toThrow();
    }
  });
  it('includes jitter, budget and timeout only when set', () => {
    const resilient = retrySnippet(RESILIENT, 750);
    expect(resilient).toContain('Math.random() * delay');
    expect(resilient).toContain('tokens');
    expect(resilient).toContain('AbortSignal.timeout(750)');
    expect(retrySnippet(NAIVE, 1000)).not.toContain('tokens');
  });
});
