import { describe, expect, it } from 'vitest';

import { blockStrategyFromEnv } from '../block-strategy-from-env.js';

describe('blockStrategyFromEnv', () => {
  it('defaults to pause', () => {
    expect(blockStrategyFromEnv(undefined)).toBe('pause');
    expect(blockStrategyFromEnv('')).toBe('pause');
    expect(blockStrategyFromEnv('anything')).toBe('pause');
  });

  it('recognises continue case-insensitively', () => {
    expect(blockStrategyFromEnv('continue')).toBe('continue');
    expect(blockStrategyFromEnv(' CONTINUE ')).toBe('continue');
  });
});
