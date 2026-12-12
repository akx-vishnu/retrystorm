import type { Outcome, Verdict } from '../sim/analyze';

const COPY: Record<Outcome, { title: string; text: (v: Verdict) => string }> = {
  healthy: { title: 'Unbothered', text: () => 'The slowdown never pushed success below 90%.' },
  recovered: {
    title: 'Recovers',
    text: (v) =>
      v.recoveryS! <= 0 ? 'Back to normal as soon as the slowdown ends.' : `Back to normal ${v.recoveryS} s after the slowdown ends.`,
  },
  stuck: {
    title: 'Stays down',
    text: () => 'The slowdown ended, but the service did not come back before the run finished. The load it creates keeps it down.',
  },
  overloaded: {
    title: 'Too small',
    text: () => 'This service fails even before the slowdown. Add workers or lower the traffic.',
  },
};

export function VerdictCard({ verdict }: { verdict: Verdict }) {
  const copy = COPY[verdict.outcome];
  return (
    <div className={`verdict ${verdict.outcome}`}>
      <h3>{copy.title}</h3>
      <p>{copy.text(verdict)}</p>
      <dl>
        <div>
          <dt>requests served</dt>
          <dd>{Math.round(verdict.successPct)}%</dd>
        </div>
        <div>
          <dt>attempts per request</dt>
          <dd>{verdict.amplification.toFixed(2)}×</dd>
        </div>
      </dl>
    </div>
  );
}
