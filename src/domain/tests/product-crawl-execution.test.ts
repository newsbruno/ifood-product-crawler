import { describe, expect, it } from 'vitest';

import { productCrawlExecutionSchema } from '../product-crawl-execution.schema.js';
import type { RetryDecision } from '../retry-decision.schema.js';

const successfulOutcome = {
  kind: 'success' as const,
  result: {
    title: 'Product',
    normal_price: 'R$ 10,00',
    discount_price: null,
    product_url: 'https://example.com/product?item=1',
    image_url: null,
    status: 'success' as const,
    error_message: null,
  },
};

const diagnostics = {
  requestedUrl: successfulOutcome.result.product_url,
  finalUrl: successfulOutcome.result.product_url,
  documentStatus: 200,
  itemResponseStatus: 200,
  itemResponseState: 'received' as const,
  retryAfter: null,
};

const retryDecision: RetryDecision = { retry: false, reason: 'SUCCESS' };

function createAttempt(
  attemptNumber: number,
  durationMs: number,
  decision: RetryDecision = retryDecision,
) {
  return {
    attemptNumber,
    durationMs,
    diagnostics,
    retryDecision: decision,
    retryDelay: decision.retry
      ? { durationMs: 100, source: 'backoff' as const }
      : null,
    outcome: successfulOutcome,
  };
}

describe('productCrawlExecutionSchema', () => {
  it('accepts an observable single-attempt execution', () => {
    const result = productCrawlExecutionSchema.safeParse({
      totalDurationMs: 25,
      attempts: [createAttempt(1, 25)],
      outcome: successfulOutcome,
    });

    expect(result.success).toBe(true);
  });

  it('accepts retry waiting time in total execution duration', () => {
    const retryingAttempt = createAttempt(1, 25, {
      retry: true,
      reason: 'RETRY_ALLOWED',
    });
    const finalAttempt = createAttempt(2, 30);
    const result = productCrawlExecutionSchema.safeParse({
      totalDurationMs: 155,
      attempts: [retryingAttempt, finalAttempt],
      outcome: successfulOutcome,
    });

    expect(result.success).toBe(true);
  });

  it('rejects non-sequential attempt numbers', () => {
    const retryingAttempt = createAttempt(2, 25, {
      retry: true,
      reason: 'RETRY_ALLOWED',
    });
    const result = productCrawlExecutionSchema.safeParse({
      totalDurationMs: 155,
      attempts: [retryingAttempt, createAttempt(4, 30)],
      outcome: successfulOutcome,
    });

    expect(result.success).toBe(false);
  });

  it('accepts a resumed execution starting above attempt one', () => {
    const result = productCrawlExecutionSchema.safeParse({
      totalDurationMs: 25,
      attempts: [createAttempt(2, 25)],
      outcome: successfulOutcome,
    });

    expect(result.success).toBe(true);
  });

  it('rejects an inconsistent total duration', () => {
    const result = productCrawlExecutionSchema.safeParse({
      totalDurationMs: 30,
      attempts: [createAttempt(1, 25)],
      outcome: successfulOutcome,
    });

    expect(result.success).toBe(false);
  });

  it('rejects an outcome different from the final attempt', () => {
    const result = productCrawlExecutionSchema.safeParse({
      totalDurationMs: 25,
      attempts: [createAttempt(1, 25)],
      outcome: {
        kind: 'failure',
        result: {
          title: null,
          normal_price: null,
          discount_price: null,
          product_url: successfulOutcome.result.product_url,
          image_url: null,
          status: 'error',
          error_message: 'Failure',
        },
        error: { code: 'NETWORK', retryable: true, message: 'Failure' },
      },
    });

    expect(result.success).toBe(false);
  });

  it('rejects a non-final attempt that stops retrying', () => {
    const result = productCrawlExecutionSchema.safeParse({
      totalDurationMs: 50,
      attempts: [createAttempt(1, 25), createAttempt(2, 25)],
      outcome: successfulOutcome,
    });

    expect(result.success).toBe(false);
  });

  it('rejects a final attempt that still allows retry', () => {
    const result = productCrawlExecutionSchema.safeParse({
      totalDurationMs: 25,
      attempts: [
        createAttempt(1, 25, { retry: true, reason: 'RETRY_ALLOWED' }),
      ],
      outcome: successfulOutcome,
    });

    expect(result.success).toBe(false);
  });
});
