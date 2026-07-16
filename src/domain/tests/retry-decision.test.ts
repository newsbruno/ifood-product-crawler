import { describe, expect, it } from 'vitest';

import { retryDecisionSchema } from '../retry-decision.schema.js';

describe('retryDecisionSchema', () => {
  it('accepts the allowed retry combination', () => {
    expect(
      retryDecisionSchema.safeParse({ retry: true, reason: 'RETRY_ALLOWED' }).success,
    ).toBe(true);
  });

  it('accepts a stopped success decision', () => {
    expect(
      retryDecisionSchema.safeParse({ retry: false, reason: 'SUCCESS' }).success,
    ).toBe(true);
  });

  it('rejects a contradictory retry decision', () => {
    expect(
      retryDecisionSchema.safeParse({ retry: true, reason: 'SUCCESS' }).success,
    ).toBe(false);
  });
});
