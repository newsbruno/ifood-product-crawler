import { describe, expect, it } from 'vitest';

import { executePersistedCrawlRunInputSchema } from '../schemas/execute-persisted-crawl-run-input.schema.js';

describe('executePersistedCrawlRunInputSchema', () => {
  it('accepts bounded local concurrency', () => {
    expect(
      executePersistedCrawlRunInputSchema.parse({
        runId: '11111111-1111-4111-8111-111111111111',
        concurrency: 2,
      }),
    ).toEqual({
      runId: '11111111-1111-4111-8111-111111111111',
      concurrency: 2,
    });
  });

  it('rejects concurrency above the local safety limit', () => {
    expect(() =>
      executePersistedCrawlRunInputSchema.parse({
        runId: '11111111-1111-4111-8111-111111111111',
        concurrency: 11,
      }),
    ).toThrow();
  });
});
