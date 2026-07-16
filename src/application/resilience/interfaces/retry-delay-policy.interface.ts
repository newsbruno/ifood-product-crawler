import type { RetryDelay } from '../../../domain/retry-delay.schema.js';

export interface RetryDelayPolicy {
  calculate(attemptNumber: number, retryAfter: string | null): RetryDelay;
}
