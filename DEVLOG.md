# RetryStorm DEVLOG

## 2026-12-12: built and shipped

**What:** a browser simulator for retry storms and metastable failures, comparing two retry policies on the same traffic.

**Why this idea:** retry storms are a well known cause of long outages, every backend developer writes retry code, and the failure is much easier to grasp when seen. Existing tools found by search (a Streamlit collection, a Python lab, a general system-design simulator) need installing or are broader; none of the results offered a side by side policy comparison on a hosted page.

**Scores (1 to 10: demand, gap, one-run fit, audience, portfolio):**

| Idea | Demand | Gap | Fit | Audience | Portfolio | Total |
|---|---|---|---|---|---|---|
| RetryStorm | 7 | 7 | 9 | 8 | 9 | 40 |
| Slopsquat check (web) | 8 | 6 | 8 | 7 | 6 | 35 |
| Lockfile diff risk report | 7 | 5 | 8 | 6 | 7 | 33 |
| WebMCP tool linter | 4 | 8 | 7 | 5 | 7 | 31 |
| Agent Trace Viewer (queue) | 6 | 3 | 7 | 6 | 6 | 28 |

**Key decision:** separate seeded random streams for arrivals, service times and jitter, so both policies face exactly the same arrivals and the comparison is fair.

**Bug:** a UI test failed only in the full run. Clearing `location.hash` in one test's cleanup fired `hashchange` later, inside the next test, and reset its state. Cleanup now uses `history.replaceState`.

**Lesson:** browser events fired during test cleanup can arrive in the next test.

**Tests:** 28.

**Screenshots:** docs\overview.png, marketing\slide-*.png
