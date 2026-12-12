const WINDOW = 50;
const MIN_SAMPLES = 20;
const FAILURE_RATIO = 0.5;
const COOLDOWN_MS = 2000;
const PROBES = 5;

/**
 * Circuit breaker shared by all clients. Opens when half of the recent attempts
 * fail, waits, then lets a few probes through: one success closes it, one
 * failure opens it again.
 */
export class CircuitBreaker {
  private outcomes: boolean[] = [];
  private openedAt: number | null = null;
  private probesLeft = 0;
  private halfOpen = false;

  get isOpen(): boolean {
    return this.openedAt !== null;
  }

  allow(now: number): boolean {
    if (this.openedAt !== null) {
      if (now - this.openedAt < COOLDOWN_MS) return false;
      this.openedAt = null;
      this.halfOpen = true;
      this.probesLeft = PROBES;
    }
    if (!this.halfOpen) return true;
    if (this.probesLeft === 0) return false;
    this.probesLeft--;
    return true;
  }

  record(ok: boolean, now: number): void {
    if (this.openedAt !== null) return;
    if (this.halfOpen) {
      this.halfOpen = false;
      if (!ok) this.open(now);
      return;
    }
    this.outcomes.push(ok);
    if (this.outcomes.length > WINDOW) this.outcomes.shift();
    const failures = this.outcomes.filter((o) => !o).length;
    if (this.outcomes.length >= MIN_SAMPLES && failures / this.outcomes.length >= FAILURE_RATIO) this.open(now);
  }

  private open(now: number): void {
    this.openedAt = now;
    this.outcomes = [];
  }
}
