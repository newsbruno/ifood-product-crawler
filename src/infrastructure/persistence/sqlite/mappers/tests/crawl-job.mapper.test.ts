import { describe, expect, it } from 'vitest';

import { CrawlJobMapper } from '../crawl-job.mapper.js';

describe('CrawlJobMapper', () => {
  it('maps nullable database fields explicitly', () => {
    expect(new CrawlJobMapper().toDomain({
      id: '22222222-2222-4222-8222-222222222222',
      run_id: '11111111-1111-4111-8111-111111111111',
      row_number: 2,
      raw_url: 'https://example.com/product?item=1',
      normalized_url: 'https://example.com/product?item=1',
      url_hash: 'a'.repeat(64),
      status: 'pending',
      attempts: 0,
      last_error_code: null,
      last_error_message: null,
      created_at: '2026-07-13T12:00:00.000Z',
      updated_at: '2026-07-13T12:00:00.000Z',
    })).toMatchObject({
      rowNumber: 2,
      status: 'pending',
      attempts: 0,
      lastErrorCode: null,
    });
  });
});
