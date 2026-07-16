import { describe, expect, it } from 'vitest';

import { gatewayOptionsFromEnv } from '../gateway-options-from-env.js';

describe('gatewayOptionsFromEnv', () => {
  it('defaults timeouts when unset', () => {
    expect(gatewayOptionsFromEnv({})).toEqual({
      navigationTimeoutMs: 30_000,
      responseTimeoutMs: 10_000,
    });
  });

  it('reads timeouts from the environment', () => {
    expect(
      gatewayOptionsFromEnv({
        CRAWLER_NAVIGATION_TIMEOUT_MS: '15000',
        CRAWLER_RESPONSE_TIMEOUT_MS: '8000',
      }),
    ).toEqual({ navigationTimeoutMs: 15_000, responseTimeoutMs: 8_000 });
  });

  it('falls back to defaults for out-of-range or invalid values', () => {
    for (const value of ['0', '500', '999', '120001', 'abc', '-1', '']) {
      expect(
        gatewayOptionsFromEnv({
          CRAWLER_NAVIGATION_TIMEOUT_MS: value,
          CRAWLER_RESPONSE_TIMEOUT_MS: value,
        }),
      ).toEqual({ navigationTimeoutMs: 30_000, responseTimeoutMs: 10_000 });
    }
  });
});
