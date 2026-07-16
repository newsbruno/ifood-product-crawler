import type { EpochClock } from '../../application/interfaces/epoch-clock.interface.js';

export class SystemEpochClock implements EpochClock {
  now(): number {
    return Date.now();
  }
}
