import { useState } from 'react';
import type { Bucket, Scenario } from '../sim/types';

const W = 600;
const H = 200;
const QH = 56;

interface Props {
  buckets: Bucket[];
  scenario: Scenario;
  /** Shared vertical scales so the two policies can be compared by eye. */
  maxRate: number;
  maxQueue: number;
  label: string;
}

export function Chart({ buckets, scenario, maxRate, maxQueue, label }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const step = W / buckets.length;
  const x = (i: number) => (i + 0.5) * step;
  const y = (v: number, max: number, h: number) => h - (v / Math.max(1, max)) * (h - 6);
  const line = (pick: (b: Bucket) => number, max = maxRate, h = H) =>
    buckets.map((b, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(pick(b), max, h).toFixed(1)}`).join('');
  const area = (pick: (b: Bucket) => number, max = maxRate, h = H) =>
    `${line(pick, max, h)}L${x(buckets.length - 1)} ${h}L${x(0)} ${h}Z`;

  const { startS, lengthS } = scenario.slowdown;
  const bandX = Math.min(W, startS * step);
  const band = <rect className="band" x={bandX} y="0" width={Math.max(0, Math.min(W - bandX, lengthS * step))} height="100%" />;
  const shown = hover === null ? null : buckets[hover];

  return (
    <figure
      className="chart"
      onPointerLeave={() => setHover(null)}
      onPointerMove={(e) => {
        const box = e.currentTarget.getBoundingClientRect();
        const i = Math.floor(((e.clientX - box.left) / box.width) * buckets.length);
        setHover(Math.min(buckets.length - 1, Math.max(0, i)));
      }}
    >
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`${label}: attempts and successful requests per second`}>
        {band}
        <path className="area-total" d={area((b) => b.requests + b.retries)} />
        <path className="line-retry" d={line((b) => b.requests + b.retries)} />
        <path className="line-req" d={line((b) => b.requests)} />
        <path className="line-ok" d={line((b) => b.succeeded)} />
        {hover !== null && <line className="cursor" x1={x(hover)} x2={x(hover)} y1="0" y2={H} />}
      </svg>
      <svg className="queue" viewBox={`0 0 ${W} ${QH}`} preserveAspectRatio="none" role="img" aria-label={`${label}: server queue length`}>
        {band}
        <path className="area-queue" d={area((b) => b.queue, maxQueue, QH)} />
        {buckets.map((b, i) => (b.breakerOpen ? <rect key={i} className="open" x={i * step} y="0" width={step} height="6" /> : null))}
        {hover !== null && <line className="cursor" x1={x(hover)} x2={x(hover)} y1="0" y2={QH} />}
      </svg>
      <figcaption>
        {shown ? (
          <>
            second {hover! + 1}: {shown.requests} new, {shown.retries} retries, <b>{shown.succeeded} ok</b>, queue {shown.queue}
            {shown.breakerOpen ? ', breaker open' : ''}
          </>
        ) : (
          <>
            top: attempts and successes per second (peak {maxRate}) · bottom: queue (peak {maxQueue})
          </>
        )}
      </figcaption>
    </figure>
  );
}
