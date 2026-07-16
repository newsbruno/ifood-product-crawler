import { describe, expect, it } from 'vitest';

import { interruptCrawlRunInputSchema } from '../schemas/interrupt-crawl-run-input.schema.js';

describe('interruptCrawlRunInputSchema', () => {
  it('accepts a run identifier and interruption timestamp', () => {
    expect(
      interruptCrawlRunInputSchema.parse({
        runId: '11111111-1111-4111-8111-111111111111',
        interruptedAt: '2026-07-13T12:05:00.000Z',
      }),
    ).toEqual({
      runId: '11111111-1111-4111-8111-111111111111',
      interruptedAt: '2026-07-13T12:05:00.000Z',
    });
  });

  it('rejects an invalid timestamp', () => {
    expect(() =>
      interruptCrawlRunInputSchema.parse({
        runId: '11111111-1111-4111-8111-111111111111',
        interruptedAt: 'later',
      }),
    ).toThrow();
  });
});
