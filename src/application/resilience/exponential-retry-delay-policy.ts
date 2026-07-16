import type { EpochClock } from '../interfaces/epoch-clock.interface.js';
import type { RandomSource } from '../interfaces/random-source.interface.js';
import { retryDelaySchema, type RetryDelay } from '../../domain/retry-delay.schema.js';
import type { RetryDelayPolicy } from './interfaces/retry-delay-policy.interface.js';
import {
  retryDelayOptionsSchema,
  type RetryDelayOptions,
} from './retry-delay-options.schema.js';

export class ExponentialRetryDelayPolicy implements RetryDelayPolicy {
  private readonly options: RetryDelayOptions;

  constructor(
    options: RetryDelayOptions,
    private readonly randomSource: RandomSource,
    private readonly epochClock: EpochClock,
  ) {
    this.options = retryDelayOptionsSchema.parse(options);
  }

  calculate(attemptNumber: number, retryAfter: string | null): RetryDelay {
    if (!Number.isInteger(attemptNumber) || attemptNumber < 1) {
      throw new Error('Attempt number must be a positive integer');
    }

    const backoffDurationMs = this.calculateBackoff(attemptNumber);
    const retryAfterDurationMs = this.parseRetryAfter(retryAfter);

    if (
      retryAfterDurationMs !== null &&
      retryAfterDurationMs >= backoffDurationMs
    ) {
      return retryDelaySchema.parse({
        durationMs: retryAfterDurationMs,
        source: 'retry_after',
      });
    }

    return retryDelaySchema.parse({
      durationMs: backoffDurationMs,
      source: 'backoff',
    });
  }

  private calculateBackoff(attemptNumber: number): number {
    const exponentialDelay =
      this.options.baseDelayMs * 2 ** (attemptNumber - 1);
    const randomValue = this.randomSource.next();

    if (randomValue < 0 || randomValue >= 1) {
      throw new Error('Random source must return a value from zero up to one');
    }

    const jitter = Math.floor(
      randomValue * (this.options.maximumJitterMs + 1),
    );

    return Math.min(
      exponentialDelay + jitter,
      this.options.maximumDelayMs,
    );
  }

  private parseRetryAfter(value: string | null): number | null {
    if (value === null) {
      return null;
    }

    const trimmedValue = value.trim();
    let durationMs: number;

    if (/^\d+$/.test(trimmedValue)) {
      durationMs = Number(trimmedValue) * 1_000;
    } else {
      const retryAt = Date.parse(trimmedValue);
      if (!Number.isFinite(retryAt)) {
        return null;
      }

      durationMs = retryAt - this.epochClock.now();
    }

    if (!Number.isFinite(durationMs) || durationMs <= 0) {
      return null;
    }

    return Math.min(Math.ceil(durationMs), this.options.maximumDelayMs);
  }
}
