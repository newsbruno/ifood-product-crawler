import { describe, expect, it } from 'vitest';

import { createCrawlRunInputSchema } from '../schemas/create-crawl-run-input.schema.js';

const runId = '11111111-1111-4111-8111-111111111111';
const jobId = '22222222-2222-4222-8222-222222222222';
const productUrl = 'https://example.com/product?item=1';

function createInput() {
  return {
    id: runId,
    inputFile: 'products.xlsx',
    startedAt: '2026-07-13T12:00:00.000Z',
    totalUrls: 1,
    jobs: [
      {
        id: jobId,
        rowNumber: 2,
        rawUrl: productUrl,
        normalizedUrl: productUrl,
        urlHash: 'a'.repeat(64),
        status: 'pending' as const,
        lastErrorCode: null,
        lastErrorMessage: null,
      },
    ],
    inputRows: [
      {
        rowNumber: 2,
        rawUrl: productUrl,
        normalizedUrl: productUrl,
        jobId,
        duplicateOfRowNumber: null,
      },
    ],
  };
}

describe('createCrawlRunInputSchema', () => {
  it('accepts a consistent initial run', () => {
    expect(createCrawlRunInputSchema.safeParse(createInput()).success).toBe(true);
  });

  it('rejects a valid URL job that does not start pending', () => {
    const input = createInput();
    const invalidInput = {
      ...input,
      jobs: [
        {
          ...input.jobs[0]!,
          status: 'failed_permanent' as const,
        },
      ],
    };

    expect(createCrawlRunInputSchema.safeParse(invalidInput).success).toBe(false);
  });

  it('rejects an input row referencing an unknown job', () => {
    const input = createInput();
    input.inputRows[0]!.jobId = '33333333-3333-4333-8333-333333333333';

    expect(createCrawlRunInputSchema.safeParse(input).success).toBe(false);
  });
});
