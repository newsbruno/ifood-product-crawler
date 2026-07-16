import type { MonotonicClock } from '../../application/interfaces/monotonic-clock.interface.js';

export class PerformanceMonotonicClock implements MonotonicClock {
  now(): number {
    return performance.now();
  }
}
