import type { AttemptStartGate } from '../../application/interfaces/attempt-start-gate.interface.js';
import type { TimeProvider } from './interfaces/time-provider.interface.js';
import {
  rateLimiterOptionsSchema,
  type RateLimiterOptions,
} from './scheduler-options.schema.js';
import { SystemTimeProvider } from './system-time-provider.js';

export class SlidingWindowStartRateLimiter implements AttemptStartGate {
  private readonly options: RateLimiterOptions;
  private readonly starts: number[] = [];
  private pending = Promise.resolve();

  constructor(
    options: RateLimiterOptions,
    private readonly timeProvider: TimeProvider = new SystemTimeProvider(),
  ) {
    this.options = rateLimiterOptionsSchema.parse(options);
  }

  acquire(): Promise<void> {
    const acquisition = this.pending.then(() => this.waitForSlot());
    this.pending = acquisition.catch(() => undefined);
    return acquisition;
  }

  private async waitForSlot(): Promise<void> {
    while (true) {
      const now = this.timeProvider.now();
      this.removeExpiredStarts(now);

      if (this.starts.length < this.options.maxStarts) {
        this.starts.push(now);
        return;
      }

      const earliestStart = this.starts[0];
      if (earliestStart === undefined) {
        continue;
      }

      await this.timeProvider.sleep(
        Math.max(1, earliestStart + this.options.intervalMs - now),
      );
    }
  }

  private removeExpiredStarts(now: number): void {
    while (
      this.starts[0] !== undefined &&
      this.starts[0] <= now - this.options.intervalMs
    ) {
      this.starts.shift();
    }
  }
}
