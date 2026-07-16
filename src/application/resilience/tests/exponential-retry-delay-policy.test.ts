import { describe, expect, it } from 'vitest';

import type { EpochClock } from '../../interfaces/epoch-clock.interface.js';
import type { RandomSource } from '../../interfaces/random-source.interface.js';
import { ExponentialRetryDelayPolicy } from '../exponential-retry-delay-policy.js';

class FixedRandomSource implements RandomSource {
  constructor(private readonly value: number) {}

  next(): number {
    return this.value;
  }
}

class FixedEpochClock implements EpochClock {
  constructor(private readonly value: number) {}

  now(): number {
    return this.value;
  }
}

const options = {
  baseDelayMs: 1_000,
  maximumDelayMs: 30_000,
  maximumJitterMs: 500,
};

function createPolicy(
  randomValue = 0,
  epochMs = Date.parse('2026-07-13T12:00:00.000Z'),
): ExponentialRetryDelayPolicy {
  return new ExponentialRetryDelayPolicy(
    options,
    new FixedRandomSource(randomValue),
    new FixedEpochClock(epochMs),
  );
}

describe('ExponentialRetryDelayPolicy', () => {
  it('increases exponential backoff by attempt number', () => {
    expect(createPolicy().calculate(1, null)).toEqual({
      durationMs: 1_000,
      source: 'backoff',
    });
    expect(createPolicy().calculate(2, null)).toEqual({
      durationMs: 2_000,
      source: 'backoff',
    });
  });

  it('adds deterministic bounded jitter', () => {
    expect(createPolicy(0.5).calculate(1, null)).toEqual({
      durationMs: 1_250,
      source: 'backoff',
    });
  });

  it('caps exponential delay and jitter', () => {
    expect(createPolicy(0.999).calculate(10, null)).toEqual({
      durationMs: 30_000,
      source: 'backoff',
    });
  });

  it('uses a larger seconds-based Retry-After value', () => {
    expect(createPolicy().calculate(1, '5')).toEqual({
      durationMs: 5_000,
      source: 'retry_after',
    });
  });

  it('caps an excessive Retry-After value', () => {
    expect(createPolicy().calculate(1, '120')).toEqual({
      durationMs: 30_000,
      source: 'retry_after',
    });
  });

  it('parses an HTTP-date Retry-After value', () => {
    expect(
      createPolicy().calculate(1, 'Mon, 13 Jul 2026 12:00:08 GMT'),
    ).toEqual({
      durationMs: 8_000,
      source: 'retry_after',
    });
  });

  it('falls back for invalid or expired Retry-After values', () => {
    expect(createPolicy().calculate(1, 'invalid')).toEqual({
      durationMs: 1_000,
      source: 'backoff',
    });
    expect(
      createPolicy().calculate(1, 'Mon, 13 Jul 2026 11:59:00 GMT'),
    ).toEqual({
      durationMs: 1_000,
      source: 'backoff',
    });
  });

  it('rejects invalid random source values', () => {
    expect(() => createPolicy(1).calculate(1, null)).toThrow(
      'Random source must return a value from zero up to one',
    );
  });

  it('rejects an invalid attempt number and configuration', () => {
    expect(() => createPolicy().calculate(0, null)).toThrow(
      'Attempt number must be a positive integer',
    );
    expect(
      () => new ExponentialRetryDelayPolicy(
        { baseDelayMs: 2_000, maximumDelayMs: 1_000, maximumJitterMs: 0 },
        new FixedRandomSource(0),
        new FixedEpochClock(0),
      ),
    ).toThrow();
  });
});
