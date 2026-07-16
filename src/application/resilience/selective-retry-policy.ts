import type { CrawlErrorCode } from '../../domain/classified-error.schema.js';
import type { ProductCrawlOutcome } from '../../domain/product-crawl-outcome.schema.js';
import {
  retryDecisionSchema,
  type RetryDecision,
} from '../../domain/retry-decision.schema.js';
import type { RetryPolicy } from './interfaces/retry-policy.interface.js';
import {
  retryPolicyOptionsSchema,
  type RetryPolicyOptions,
} from './retry-policy-options.schema.js';

export class SelectiveRetryPolicy implements RetryPolicy {
  private readonly maxAttempts: number;
  private readonly retryableErrorCodes: ReadonlySet<CrawlErrorCode>;

  constructor(options: RetryPolicyOptions) {
    const validatedOptions = retryPolicyOptionsSchema.parse(options);
    this.maxAttempts = validatedOptions.maxAttempts;
    this.retryableErrorCodes = new Set(validatedOptions.retryableErrorCodes);
  }

  evaluate(attemptNumber: number, outcome: ProductCrawlOutcome): RetryDecision {
    if (!Number.isInteger(attemptNumber) || attemptNumber < 1) {
      throw new Error('Attempt number must be a positive integer');
    }

    if (outcome.kind === 'success') {
      return this.decision(false, 'SUCCESS');
    }

    if (!outcome.error.retryable) {
      return this.decision(false, 'NON_RETRYABLE_ERROR');
    }

    if (!this.retryableErrorCodes.has(outcome.error.code)) {
      return this.decision(false, 'ERROR_CODE_NOT_ALLOWED');
    }

    if (attemptNumber >= this.maxAttempts) {
      return this.decision(false, 'ATTEMPT_LIMIT_REACHED');
    }

    return this.decision(true, 'RETRY_ALLOWED');
  }

  private decision(
    retry: boolean,
    reason: RetryDecision['reason'],
  ): RetryDecision {
    return retryDecisionSchema.parse({ retry, reason });
  }
}
