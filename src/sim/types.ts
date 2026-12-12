export type Backoff = 'none' | 'fixed' | 'exponential';

/** How one client retries, and how the server protects itself. */
export interface Policy {
  /** Total tries per request, including the first one. */
  maxAttempts: number;
  backoff: Backoff;
  baseDelayMs: number;
  maxDelayMs: number;
  /** Full jitter: wait a random time between 0 and the backoff delay. */
  jitter: boolean;
  /** Retries allowed as a percentage of new requests. 0 means no budget. */
  retryBudgetPct: number;
  circuitBreaker: boolean;
  /** Longest server queue before new attempts are rejected. */
  maxQueue: number;
  /** Server skips queued work whose client has already given up. */
  dropExpired: boolean;
}

export interface Scenario {
  requestsPerSecond: number;
  workers: number;
  serviceMs: number;
  timeoutMs: number;
  durationS: number;
  /** A temporary slowdown: service time is multiplied by `factor`. */
  slowdown: { startS: number; lengthS: number; factor: number };
}

/** Counters for one second of simulated time. */
export interface Bucket {
  requests: number;
  retries: number;
  succeeded: number;
  failed: number;
  /** Work the server finished after the client had stopped waiting. */
  wasted: number;
  /** Queue length at the end of the second. */
  queue: number;
  breakerOpen: boolean;
}

export interface Result {
  buckets: Bucket[];
  totals: { requests: number; attempts: number; succeeded: number; failed: number; wasted: number };
}
