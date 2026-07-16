import { describe, expect, it } from 'vitest';

import { CrawlAttemptMapper } from '../crawl-attempt.mapper.js';

describe('CrawlAttemptMapper', () => {
  it('maps retry diagnostics and delay into the persisted domain record', () => {
    expect(
      new CrawlAttemptMapper().toDomain({
        id: '66666666-6666-4666-8666-666666666666',
        job_id: '22222222-2222-4222-8222-222222222222',
        attempt_number: 1,
        started_at: '2026-07-13T12:01:00.000Z',
        finished_at: '2026-07-13T12:01:02.000Z',
        duration_ms: 2_000,
        retry_delay_ms: 1_250,
        retry_delay_source: 'backoff',
        requested_url: 'https://example.com/product?item=1',
        final_url: null,
        document_status: null,
        item_response_status: null,
        item_response_state: 'not_started',
        retry_after: null,
        outcome_kind: 'failure',
        error_code: 'NETWORK',
        error_message: 'Connection reset',
        retry_decision: 'RETRY_ALLOWED',
        created_at: '2026-07-13T12:01:02.000Z',
      }),
    ).toMatchObject({
      attemptNumber: 1,
      retryDelay: { durationMs: 1_250, source: 'backoff' },
      diagnostics: { itemResponseState: 'not_started' },
      outcomeKind: 'failure',
      errorCode: 'NETWORK',
      retryDecisionReason: 'RETRY_ALLOWED',
    });
  });
});
