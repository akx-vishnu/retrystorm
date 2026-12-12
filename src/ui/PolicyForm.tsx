import { useId } from 'react';
import { LIMITS } from '../lib/share';
import type { Backoff, Policy } from '../sim/types';
import { Slider, Toggle } from './fields';

export function PolicyForm({ policy, onChange }: { policy: Policy; onChange: (p: Policy) => void }) {
  const id = useId();
  const set = <K extends keyof Policy>(key: K, value: Policy[K]) => onChange({ ...policy, [key]: value });
  return (
    <details className="policy">
      <summary>Edit policy</summary>
      <Slider label="Tries per request" value={policy.maxAttempts} range={LIMITS.maxAttempts} onChange={(v) => set('maxAttempts', v)} />
      <div className="field">
        <label htmlFor={id}>Backoff</label>
        <select id={id} value={policy.backoff} onChange={(e) => set('backoff', e.target.value as Backoff)}>
          <option value="none">none, retry at once</option>
          <option value="fixed">fixed delay</option>
          <option value="exponential">exponential</option>
        </select>
      </div>
      {policy.backoff !== 'none' && (
        <>
          <Slider label="Base delay" unit=" ms" step={10} value={policy.baseDelayMs} range={LIMITS.baseDelayMs} onChange={(v) => set('baseDelayMs', v)} />
          <Toggle label="Full jitter" checked={policy.jitter} onChange={(v) => set('jitter', v)} />
        </>
      )}
      <Slider label="Retry budget (0 = off)" unit="%" value={policy.retryBudgetPct} range={LIMITS.retryBudgetPct} onChange={(v) => set('retryBudgetPct', v)} />
      <Slider label="Server queue limit" step={10} value={policy.maxQueue} range={LIMITS.maxQueue} onChange={(v) => set('maxQueue', v)} />
      <Toggle label="Server drops work the client gave up on" checked={policy.dropExpired} onChange={(v) => set('dropExpired', v)} />
      <Toggle label="Circuit breaker" checked={policy.circuitBreaker} onChange={(v) => set('circuitBreaker', v)} />
    </details>
  );
}
