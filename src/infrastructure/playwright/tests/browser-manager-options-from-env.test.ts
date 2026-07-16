import { describe, expect, it } from 'vitest';

import { resolveHeadlessFromEnv } from '../browser-manager-options-from-env.js';

describe('resolveHeadlessFromEnv', () => {
  it('defaults to headless when unset', () => {
    expect(resolveHeadlessFromEnv(undefined)).toBe(true);
  });

  it('disables headless for recognised falsey values', () => {
    for (const value of ['false', '0', 'no', 'off', 'FALSE', ' Off ']) {
      expect(resolveHeadlessFromEnv(value)).toBe(false);
    }
  });

  it('keeps headless for any other value', () => {
    for (const value of ['true', '1', 'yes', 'headful', '']) {
      expect(resolveHeadlessFromEnv(value)).toBe(true);
    }
  });
});
