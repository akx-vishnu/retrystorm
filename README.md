# RetryStorm

[![CI](https://github.com/akx-vishnu/retrystorm/actions/workflows/ci.yml/badge.svg)](https://github.com/akx-vishnu/retrystorm/actions/workflows/ci.yml)

**Will your retries take the service down?** A browser simulator for retry storms and metastable failures: the outages that continue after their cause has gone.

**Live:** https://retrystorm.vercel.app

![RetryStorm comparing two retry policies](docs/overview.png)

## Features

- Two policies side by side on identical traffic, with a plain verdict: stays down, recovers (and how fast), unbothered, or too small.
- Client controls: tries per request, none, fixed or exponential backoff, full jitter, retry budget, circuit breaker.
- Server controls: queue limit, dropping work whose client has already given up.
- Charts of attempts, successes and queue length, plus a count of calls the server finished for nobody.
- Four ready examples, shareable links that carry the whole setup, and a copyable TypeScript retry helper.
- Seeded and repeatable. No backend, no sign-up, nothing leaves your browser.

## Architecture

```mermaid
flowchart LR
  UI[React controls] --> Setup[Scenario and two policies]
  Hash[Shared URL] --> Setup
  Setup --> Engine[Discrete-event engine]
  Engine --> Heap[Event queue]
  Engine --> Breaker[Circuit breaker]
  Engine --> Backoff[Backoff and jitter]
  Engine --> Buckets[Per-second counters]
  Buckets --> Analyze[Verdict]
  Buckets --> Charts[SVG charts]
  Analyze --> Cards[Verdict cards]
```

The simulation core in `src/sim` has no React or DOM code and is unit tested on its own.

## The model and its limits

One service with a fixed pool of workers and a first in, first out queue. Random arrivals at a steady average rate, exponential service times, and a slowdown window that multiplies service time. A timed out call keeps running on the server unless it is still queued and the server drops it. There is no network delay, autoscaling or cache. It shows the shape of a failure; it does not predict your production numbers.

## Tech stack

React, TypeScript (strict), Vite, Vitest, Testing Library, oxlint, GitHub Actions, Vercel.

## Run locally

```bash
git clone https://github.com/akx-vishnu/retrystorm.git
cd retrystorm
npm install
npm run dev
```

Checks: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.

## License

MIT. Built by [Akshaj V Nair](https://akshajvnair.vercel.app).

[![GitHub: akx-vishnu](https://img.shields.io/badge/GitHub-akx--vishnu-181717?logo=github)](https://github.com/akx-vishnu)
