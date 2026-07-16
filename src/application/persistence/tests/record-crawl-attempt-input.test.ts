import { describe, expect, it } from 'vitest';

import { recordCrawlAttemptInputSchema } from '../schemas/record-crawl-attempt-input.schema.js';

const validInput = {
  id: '66666666-6666-4666-8666-666666666666',
  runId: '11111111-1111-4111-8111-111111111111',
  jobId: '22222222-2222-4222-8222-222222222222',
  startedAt: '2026-07-13T12:01:00.000Z',
  finishedAt: '2026-07-13T12:01:02.000Z',
  recordedAt: '2026-07-13T12:01:02.000Z',
  attempt: {
    attemptNumber: 1,
    durationMs: 2_000,
    retryDelay: null,
    diagnostics: {
      requestedUrl: 'https://example.com/product?item=1',
      finalUrl: 'https://example.com/product?item=1',
      documentStatus: 200,
      itemResponseStatus: 200,
      itemResponseState: 'received' as const,
      retryAfter: null,
    },
    retryDecision: { retry: false as const, reason: 'SUCCESS' as const },
    outcome: {
      kind: 'success' as const,
      result: {
        title: 'Example',
        normal_price: 'R$ 10,00',
        discount_price: null,
        product_url: 'https://example.com/product?item=1',
        image_url: null,
        status: 'success' as const,
        error_message: null,
      },
    },
  },
};

describe('recordCrawlAttemptInputSchema', () => {
  it('accepts a validated runtime attempt with wall-clock timestamps', () => {
    expect(recordCrawlAttemptInputSchema.parse(validInput)).toEqual(validInput);
  });

  it('rejects a finish time before the attempt start', () => {
    expect(() =>
      recordCrawlAttemptInputSchema.parse({
        ...validInput,
        finishedAt: '2026-07-13T12:00:59.000Z',
      }),
    ).toThrow('Attempt finish time cannot precede its start time.');
  });
});
