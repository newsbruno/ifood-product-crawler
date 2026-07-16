import { describe, expect, it } from 'vitest';

import { claimNextCrawlJobInputSchema } from '../schemas/claim-next-crawl-job-input.schema.js';
import { releaseCrawlJobInputSchema } from '../schemas/release-crawl-job-input.schema.js';

describe('crawl job operation inputs', () => {
  it('accepts valid claim and release timestamps', () => {
    expect(
      claimNextCrawlJobInputSchema.parse({
        runId: '11111111-1111-4111-8111-111111111111',
        claimedAt: '2026-07-13T12:00:00.000Z',
      }),
    ).toEqual({
      runId: '11111111-1111-4111-8111-111111111111',
      claimedAt: '2026-07-13T12:00:00.000Z',
    });
    expect(
      releaseCrawlJobInputSchema.parse({
        runId: '11111111-1111-4111-8111-111111111111',
        jobId: '22222222-2222-4222-8222-222222222222',
        releasedAt: '2026-07-13T12:01:00.000Z',
      }),
    ).toEqual({
      runId: '11111111-1111-4111-8111-111111111111',
      jobId: '22222222-2222-4222-8222-222222222222',
      releasedAt: '2026-07-13T12:01:00.000Z',
    });
  });

  it('rejects invalid identifiers and timestamps', () => {
    expect(() =>
      claimNextCrawlJobInputSchema.parse({
        runId: 'invalid',
        claimedAt: 'today',
      }),
    ).toThrow();
    expect(() =>
      releaseCrawlJobInputSchema.parse({
        runId: '11111111-1111-4111-8111-111111111111',
        jobId: 'invalid',
        releasedAt: 'later',
      }),
    ).toThrow();
  });
});
