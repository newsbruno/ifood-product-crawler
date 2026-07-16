import { describe, expect, it } from 'vitest';

import { executePersistedCrawlWorkflowInputSchema } from '../schemas/execute-persisted-crawl-workflow-input.schema.js';

describe('executePersistedCrawlWorkflowInputSchema', () => {
  it('accepts create and resume modes', () => {
    expect(
      executePersistedCrawlWorkflowInputSchema.parse({
        mode: 'create',
        filePath: 'products.xlsx',
        concurrency: 2,
      }).mode,
    ).toBe('create');
    expect(
      executePersistedCrawlWorkflowInputSchema.parse({
        mode: 'resume',
        runId: '11111111-1111-4111-8111-111111111111',
        staleBefore: '2026-07-13T12:05:00.000Z',
        resumedAt: '2026-07-13T12:10:00.000Z',
        concurrency: 2,
      }).mode,
    ).toBe('resume');
  });

  it('rejects reversed resume timestamps', () => {
    expect(() =>
      executePersistedCrawlWorkflowInputSchema.parse({
        mode: 'resume',
        runId: '11111111-1111-4111-8111-111111111111',
        staleBefore: '2026-07-13T12:05:00.000Z',
        resumedAt: '2026-07-13T12:04:00.000Z',
        concurrency: 2,
      }),
    ).toThrow('Resume time cannot precede the stale-job cutoff.');
  });
});
