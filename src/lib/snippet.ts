import type { Policy } from '../sim/types';

/** A small TypeScript retry helper that matches the client side of a policy. */
export function retrySnippet(policy: Policy, timeoutMs: number): string {
  const delay =
    policy.backoff === 'none'
      ? '0'
      : policy.backoff === 'fixed'
        ? `${Math.min(policy.baseDelayMs, policy.maxDelayMs)}`
        : `Math.min(${policy.baseDelayMs} * 2 ** (attempt - 1), ${policy.maxDelayMs})`;
  const jittered = policy.jitter && policy.backoff !== 'none';
  const budget = policy.retryBudgetPct > 0;
  const lines = [
    ...(budget ? [`// Retry budget: retries stay near ${policy.retryBudgetPct}% of requests.`, 'let tokens = 10;', ''] : []),
    'export async function call(url: string): Promise<Response> {',
    ...(budget ? [`  tokens = Math.min(10, tokens + ${policy.retryBudgetPct / 100});`] : []),
    '  for (let attempt = 1; ; attempt++) {',
    '    try {',
    `      const res = await fetch(url, { signal: AbortSignal.timeout(${timeoutMs}) });`,
    '      if (res.status < 500 && res.status !== 429) return res;',
    '      throw new Error(`HTTP ${res.status}`);',
    '    } catch (error) {',
    `      if (attempt >= ${policy.maxAttempts}${budget ? ' || tokens < 1' : ''}) throw error;`,
    ...(budget ? ['      tokens -= 1;'] : []),
    `      const delay = ${delay};`,
    `      await new Promise((r) => setTimeout(r, ${jittered ? 'Math.random() * delay' : 'delay'}));`,
    '    }',
    '  }',
    '}',
    ...(policy.circuitBreaker ? ['', '// Also put a circuit breaker around call(), for example with the "opossum" package.'] : []),
  ];
  return lines.join('\n');
}
