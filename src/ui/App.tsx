import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { DEFAULT_SETUP, LIMITS, decodeSetup, encodeSetup, type Setup } from '../lib/share';
import { retrySnippet } from '../lib/snippet';
import { analyze } from '../sim/analyze';
import { simulate } from '../sim/engine';
import { PRESETS } from '../sim/presets';
import type { Scenario } from '../sim/types';
import { Chart } from './Chart';
import { PolicyForm } from './PolicyForm';
import { VerdictCard } from './VerdictCard';
import { Slider } from './fields';

const SIDES = ['a', 'b'] as const;
const REPO = 'https://github.com/akx-vishnu/retrystorm';

function readHash(): { setup: Setup; error: string | null } {
  try {
    return { setup: decodeSetup(window.location.hash) ?? DEFAULT_SETUP, error: null };
  } catch {
    return { setup: DEFAULT_SETUP, error: 'That shared link is damaged, so the default example is shown instead.' };
  }
}

export function App() {
  const [initial] = useState(readHash);
  const [setup, setSetup] = useState(initial.setup);
  const [error, setError] = useState(initial.error);
  const [status, setStatus] = useState('');
  const [code, setCode] = useState<'a' | 'b'>('b');

  useEffect(() => {
    const onHash = () => {
      const next = readHash();
      setSetup(next.setup);
      setError(next.error);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const deferred = useDeferredValue(setup);
  const runs = useMemo(
    () =>
      SIDES.map((side) => {
        const result = simulate(deferred.scenario, deferred[side]);
        return { side, result, verdict: analyze(result, deferred.scenario) };
      }),
    [deferred],
  );
  const all = runs.flatMap((r) => r.result.buckets);
  const maxRate = Math.max(...all.map((b) => Math.max(b.requests + b.retries, b.succeeded)));
  const maxQueue = Math.max(...all.map((b) => b.queue));

  const update = (next: Setup) => {
    // An old shared link no longer describes what is on screen.
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname);
    setSetup(next);
    setError(null);
    setStatus('');
  };
  const scenario = setup.scenario;
  const setScenario = (patch: Partial<Scenario>) => update({ ...setup, scenario: { ...scenario, ...patch } });
  const setSlow = (patch: Partial<Scenario['slowdown']>) => setScenario({ slowdown: { ...scenario.slowdown, ...patch } });
  const capacity = Math.round((scenario.workers * 1000) / scenario.serviceMs);
  const activePreset = PRESETS.find((p) => encodeSetup(p) === encodeSetup({ ...p, ...setup }));

  const copy = async (text: string, done: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setStatus(done);
    } catch {
      setStatus('Copying is blocked here. Select the text and copy it by hand.');
    }
  };
  const share = () => {
    const hash = encodeSetup(setup);
    window.history.replaceState(null, '', hash);
    void copy(window.location.href, 'Link copied.');
  };

  const snippet = retrySnippet(setup[code], scenario.timeoutMs);

  return (
    <>
      <header>
        <p className="brand">
          Retry<span>Storm</span>
        </p>
        <nav>
          <button type="button" onClick={share}>
            Copy link to this setup
          </button>
          <a href={REPO}>GitHub</a>
        </nav>
      </header>
      <main>
        <h1>A 10 second slowdown. Will your service come back?</h1>
        <p className="lead">
          When calls time out, clients retry. Retries add load, load causes more timeouts, and the outage can outlive its cause. Run two policies
          against the same traffic and see which one recovers.
        </p>
        <p className="status" role="status">
          {status}
        </p>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        <div className="presets" role="group" aria-label="Examples">
          {PRESETS.map((p) => (
            <button key={p.name} type="button" aria-pressed={p === activePreset} onClick={() => update({ scenario: p.scenario, a: p.a, b: p.b })}>
              {p.name}
            </button>
          ))}
        </div>
        <p className="note">{activePreset?.note ?? 'Your own setup.'}</p>

        <section className="scenario" aria-label="Traffic and service">
          <Slider label="Traffic" unit=" req/s" value={scenario.requestsPerSecond} range={LIMITS.requestsPerSecond} onChange={(v) => setScenario({ requestsPerSecond: v })} />
          <Slider label="Server workers" value={scenario.workers} range={LIMITS.workers} onChange={(v) => setScenario({ workers: v })} />
          <Slider label="Mean service time" unit=" ms" step={5} value={scenario.serviceMs} range={LIMITS.serviceMs} onChange={(v) => setScenario({ serviceMs: v })} />
          <Slider label="Client timeout" unit=" ms" step={50} value={scenario.timeoutMs} range={LIMITS.timeoutMs} onChange={(v) => setScenario({ timeoutMs: v })} />
          <Slider label="Slowdown length" unit=" s" value={scenario.slowdown.lengthS} range={LIMITS.lengthS} onChange={(v) => setSlow({ lengthS: v })} />
          <Slider label="Slowdown factor" unit="×" step={0.5} value={scenario.slowdown.factor} range={LIMITS.factor} onChange={(v) => setSlow({ factor: v })} />
          <p className="capacity">
            Capacity about <b>{capacity} req/s</b>, traffic <b>{scenario.requestsPerSecond} req/s</b>. The shaded band on the charts is the
            slowdown.
          </p>
        </section>

        <ul className="legend" aria-label="Chart legend">
          <li className="k-req">new requests</li>
          <li className="k-retry">all attempts, with retries</li>
          <li className="k-ok">succeeded</li>
          <li className="k-queue">server queue</li>
        </ul>

        <div className="runs">
          {runs.map(({ side, result, verdict }) => (
            <section key={side} className="run" aria-label={`Policy ${side.toUpperCase()}`}>
              <h2>Policy {side.toUpperCase()}</h2>
              <VerdictCard verdict={verdict} />
              <Chart buckets={result.buckets} scenario={deferred.scenario} maxRate={maxRate} maxQueue={maxQueue} label={`Policy ${side.toUpperCase()}`} />
              <p className="wasted">
                The server finished <b>{result.totals.wasted.toLocaleString('en-US')}</b> calls nobody was waiting for.
              </p>
              <PolicyForm policy={setup[side]} onChange={(p) => update({ ...setup, [side]: p })} />
            </section>
          ))}
        </div>

        <section className="code">
          <h2>Take the client side with you</h2>
          <div role="group" aria-label="Policy to export">
            {SIDES.map((side) => (
              <button key={side} type="button" aria-pressed={code === side} onClick={() => setCode(side)}>
                Policy {side.toUpperCase()}
              </button>
            ))}
            <button type="button" onClick={() => void copy(snippet, 'Code copied.')}>
              Copy code
            </button>
          </div>
          <pre tabIndex={0}>
            <code>{snippet}</code>
          </pre>
          <p>Queue limits and dropping expired work belong on the server. Policy A or B in the simulator shows what they change.</p>
        </section>

        <section className="model">
          <h2>What the model assumes</h2>
          <p>
            One service with a fixed pool of workers and a first in, first out queue. Requests arrive at random at a steady average rate, service
            times are exponential, and a timed out call keeps running on the server unless it is still queued and the server drops it. There is no
            network delay, autoscaling or cache. Use it to understand the shape of the failure, not to predict your numbers.
          </p>
        </section>
      </main>
      <footer>
        Everything runs in your browser. Built by <a href="https://akshajvnair-dev.vercel.app">Akshaj V Nair</a>.
      </footer>
    </>
  );
}
