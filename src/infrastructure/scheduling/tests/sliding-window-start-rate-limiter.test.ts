import { describe, expect, it } from 'vitest';

import type { TimeProvider } from '../interfaces/time-provider.interface.js';
import { SlidingWindowStartRateLimiter } from '../sliding-window-start-rate-limiter.js';

class FakeTimeProvider implements TimeProvider {
  private currentTime = 0;

  now(): number {
    return this.currentTime;
  }

  async sleep(durationMs: number): Promise<void> {
    this.currentTime += durationMs;
  }
}

describe('SlidingWindowStartRateLimiter', () => {
  it('limits task starts independently from concurrency', async () => {
    const timeProvider = new FakeTimeProvider();
    const limiter = new SlidingWindowStartRateLimiter(
      { maxStarts: 2, intervalMs: 1_000 },
      timeProvider,
    );
    const startTimes: number[] = [];

    for (let index = 0; index < 5; index += 1) {
      await limiter.acquire();
      startTimes.push(timeProvider.now());
    }

    expect(startTimes).toEqual([0, 0, 1_000, 1_000, 2_000]);
  });
});
