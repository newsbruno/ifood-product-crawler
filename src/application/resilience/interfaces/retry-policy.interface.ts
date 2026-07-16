import type { ProductCrawlOutcome } from '../../../domain/product-crawl-outcome.schema.js';
import type { RetryDecision } from '../../../domain/retry-decision.schema.js';

export interface RetryPolicy {
  evaluate(attemptNumber: number, outcome: ProductCrawlOutcome): RetryDecision;
}
