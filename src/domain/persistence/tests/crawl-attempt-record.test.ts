import { describe, expect, it } from 'vitest';

import { crawlAttemptRecordSchema } from '../crawl-attempt-record.schema.js';

const failedAttempt = {
  id: '66666666-6666-4666-8666-666666666666',
  jobId: '22222222-2222-4222-8222-222222222222',
  attemptNumber: 1,
  startedAt: '2026-07-13T12:01:00.000Z',
  finishedAt: '2026-07-13T12:01:02.000Z',
  durationMs: 2_000,
  retryDelay: { durationMs: 1_250, source: 'backoff' as const },
  diagnostics: {
    requestedUrl: 'https://example.com/product?item=1',
    finalUrl: null,
    documentStatus: null,
    itemResponseStatus: null,
    itemResponseState: 'not_started' as const,
    retryAfter: null,
  },
  outcomeKind: 'failure' as const,
  errorCode: 'NETWORK' as const,
  errorMessage: 'Connection reset',
  retryDecisionReason: 'RETRY_ALLOWED' as const,
  createdAt: '2026-07-13T12:01:02.000Z',
};

describe('crawlAttemptRecordSchema', () => {
  it('accepts a complete retryable failure record', () => {
    expect(crawlAttemptRecordSchema.parse(failedAttempt)).toEqual(
      failedAttempt,
    );
  });

  it('rejects partial error fields', () => {
    expect(() =>
      crawlAttemptRecordSchema.parse({
        ...failedAttempt,
        errorMessage: null,
      }),
    ).toThrow('Failed attempts require an error and failure decision.');
  });

  it('rejects retry decisions without matching delay data', () => {
    expect(() =>
      crawlAttemptRecordSchema.parse({
        ...failedAttempt,
        retryDelay: null,
      }),
    ).toThrow('Retry delay must match the retry decision.');
  });
});
