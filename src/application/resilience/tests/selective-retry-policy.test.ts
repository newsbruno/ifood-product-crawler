import { describe, expect, it } from 'vitest';

import { defaultRetryPolicyOptions } from '../retry-policy-options.schema.js';
import { SelectiveRetryPolicy } from '../selective-retry-policy.js';
import type { ProductCrawlOutcome } from '../../../domain/product-crawl-outcome.schema.js';

const productUrl = 'https://example.com/product?item=1';

function createFailure(
  code: 'BLOCKED' | 'NETWORK' | 'PARSE_ERROR' | 'UNAVAILABLE',
  retryable: boolean,
): ProductCrawlOutcome {
  return {
    kind: 'failure',
    result: {
      title: null,
      normal_price: null,
      discount_price: null,
      product_url: productUrl,
      image_url: null,
      status: 'error',
      error_message: 'Failure',
    },
    error: { code, retryable, message: 'Failure' },
  };
}

const successfulOutcome: ProductCrawlOutcome = {
  kind: 'success',
  result: {
    title: 'Product',
    normal_price: 'R$ 10,00',
    discount_price: null,
    product_url: productUrl,
    image_url: null,
    status: 'success',
    error_message: null,
  },
};

function createPolicy(): SelectiveRetryPolicy {
  return new SelectiveRetryPolicy(defaultRetryPolicyOptions);
}

describe('SelectiveRetryPolicy', () => {
  it('stops after a successful attempt', () => {
    expect(createPolicy().evaluate(1, successfulOutcome)).toEqual({
      retry: false,
      reason: 'SUCCESS',
    });
  });

  it('allows a classified temporary failure before the limit', () => {
    expect(createPolicy().evaluate(1, createFailure('NETWORK', true))).toEqual({
      retry: true,
      reason: 'RETRY_ALLOWED',
    });
  });

  it('stops a permanent failure', () => {
    expect(createPolicy().evaluate(1, createFailure('UNAVAILABLE', false))).toEqual({
      retry: false,
      reason: 'NON_RETRYABLE_ERROR',
    });
  });

  it('stops a retryable flag when the code is not allowed', () => {
    expect(createPolicy().evaluate(1, createFailure('PARSE_ERROR', true))).toEqual({
      retry: false,
      reason: 'ERROR_CODE_NOT_ALLOWED',
    });
  });

  it('stops a temporary failure at the attempt limit', () => {
    expect(createPolicy().evaluate(3, createFailure('BLOCKED', true))).toEqual({
      retry: false,
      reason: 'ATTEMPT_LIMIT_REACHED',
    });
  });

  it('rejects invalid policy configuration', () => {
    expect(
      () => new SelectiveRetryPolicy({ maxAttempts: 0, retryableErrorCodes: ['NETWORK'] }),
    ).toThrow();
    expect(
      () => new SelectiveRetryPolicy({
        maxAttempts: 3,
        retryableErrorCodes: ['NETWORK', 'NETWORK'],
      }),
    ).toThrow();
  });

  it('rejects an invalid attempt number', () => {
    expect(() => createPolicy().evaluate(0, createFailure('NETWORK', true))).toThrow(
      'Attempt number must be a positive integer',
    );
  });
});
