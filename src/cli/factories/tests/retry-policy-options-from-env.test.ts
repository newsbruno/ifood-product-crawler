import { describe, expect, it } from 'vitest';

import { defaultRetryPolicyOptions } from '../../../application/resilience/retry-policy-options.schema.js';
import { retryPolicyOptionsFromEnv } from '../retry-policy-options-from-env.js';

describe('retryPolicyOptionsFromEnv', () => {
  it('defaults to the standard policy when unset', () => {
    expect(retryPolicyOptionsFromEnv(undefined)).toEqual(defaultRetryPolicyOptions);
    expect(retryPolicyOptionsFromEnv(' ')).toEqual(defaultRetryPolicyOptions);
  });

  it('overrides only the attempt limit', () => {
    expect(retryPolicyOptionsFromEnv('2')).toEqual({
      ...defaultRetryPolicyOptions,
      maxAttempts: 2,
    });
  });

  it('rejects out-of-range or invalid values', () => {
    for (const value of ['0', '6', '-1', 'abc']) {
      expect(retryPolicyOptionsFromEnv(value)).toEqual(defaultRetryPolicyOptions);
    }
  });
});
