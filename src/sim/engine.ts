import { retryDelay } from './backoff';
import { CircuitBreaker } from './breaker';
import { EventQueue } from './heap';
import { createRng, exponential } from './rng';
import type { Bucket, Policy, Result, Scenario } from './types';

interface Request {
  attempts: number;
}

interface Attempt {
  request: Request;
  /** The client has stopped waiting for this attempt. */
  abandoned: boolean;
  finished: boolean;
}

type Event =
  | { kind: 'arrival' }
  | { kind: 'done'; attempt: Attempt }
  | { kind: 'timeout'; attempt: Attempt }
  | { kind: 'retry'; request: Request };

/** Unused retry budget can be saved up to this many retries. */
const BUDGET_BURST = 10;

/**
 * Discrete-event simulation of many clients calling one service with a fixed
 * number of workers and a first-in first-out queue.
 */
export function simulate(scenario: Scenario, policy: Policy, seed = 7): Result {
  const { requestsPerSecond, workers, serviceMs, timeoutMs, durationS, slowdown } = scenario;
  // Separate streams so two policies see the same arrivals.
  const arrivalRandom = createRng(seed);
  const serviceRandom = createRng(seed + 1);
  const jitterRandom = createRng(seed + 2);

  const events = new EventQueue<Event>();
  const breaker = new CircuitBreaker();
  const queue: Attempt[] = [];
  let head = 0;
  let busy = 0;
  let budget = BUDGET_BURST;

  const buckets: Bucket[] = [];
  const totals = { requests: 0, attempts: 0, succeeded: 0, failed: 0, wasted: 0 };
  let current = emptyBucket();
  const endMs = durationS * 1000;

  const serviceTime = (now: number): number => {
    const slow = now >= slowdown.startS * 1000 && now < (slowdown.startS + slowdown.lengthS) * 1000;
    return exponential(serviceRandom, serviceMs * (slow ? slowdown.factor : 1));
  };

  const start = (attempt: Attempt, now: number): void => {
    busy++;
    events.push(now + serviceTime(now), { kind: 'done', attempt });
  };

  const giveUp = (): void => {
    current.failed++;
    totals.failed++;
  };

  const retryOrFail = (request: Request, now: number): void => {
    const budgeted = policy.retryBudgetPct > 0;
    if (request.attempts >= policy.maxAttempts || (budgeted && budget < 1)) return giveUp();
    if (budgeted) budget--;
    events.push(now + retryDelay(policy, request.attempts, jitterRandom), { kind: 'retry', request });
  };

  const send = (request: Request, now: number): void => {
    // An open breaker fails the call at once; it is not retried.
    if (policy.circuitBreaker && !breaker.allow(now)) return giveUp();
    request.attempts++;
    totals.attempts++;
    if (request.attempts > 1) current.retries++;
    const attempt: Attempt = { request, abandoned: false, finished: false };
    if (busy < workers) start(attempt, now);
    else if (queue.length - head < policy.maxQueue) queue.push(attempt);
    else {
      breaker.record(false, now);
      return retryOrFail(request, now);
    }
    events.push(now + timeoutMs, { kind: 'timeout', attempt });
  };

  const takeNext = (now: number): void => {
    while (head < queue.length && busy < workers) {
      const next = queue[head++]!;
      if (!(policy.dropExpired && next.abandoned)) start(next, now);
    }
    if (head > 1024 && head * 2 > queue.length) {
      queue.splice(0, head);
      head = 0;
    }
  };

  const closeSecond = (): void => {
    current.queue = queue.length - head;
    current.breakerOpen = policy.circuitBreaker && breaker.isOpen;
    buckets.push(current);
    current = emptyBucket();
  };

  const gap = (): number => exponential(arrivalRandom, 1000 / requestsPerSecond);
  events.push(gap(), { kind: 'arrival' });

  for (;;) {
    const next = events.pop();
    if (!next || next.at >= endMs) break;
    const { at: now, value: event } = next;
    while (now >= (buckets.length + 1) * 1000) closeSecond();

    switch (event.kind) {
      case 'arrival':
        current.requests++;
        totals.requests++;
        budget = Math.min(BUDGET_BURST, budget + policy.retryBudgetPct / 100);
        send({ attempts: 0 }, now);
        events.push(now + gap(), { kind: 'arrival' });
        break;
      case 'retry':
        send(event.request, now);
        break;
      case 'done': {
        const { attempt } = event;
        busy--;
        attempt.finished = true;
        if (attempt.abandoned) {
          current.wasted++;
          totals.wasted++;
        } else {
          current.succeeded++;
          totals.succeeded++;
          breaker.record(true, now);
        }
        takeNext(now);
        break;
      }
      case 'timeout': {
        const { attempt } = event;
        if (attempt.finished) break;
        attempt.abandoned = true;
        breaker.record(false, now);
        retryOrFail(attempt.request, now);
        break;
      }
    }
  }
  while (buckets.length < durationS) closeSecond();
  return { buckets, totals };
}

const emptyBucket = (): Bucket => ({
  requests: 0,
  retries: 0,
  succeeded: 0,
  failed: 0,
  wasted: 0,
  queue: 0,
  breakerOpen: false,
});
