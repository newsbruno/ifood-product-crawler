import { describe, expect, it } from 'vitest';

import { CrawlRunMapper } from '../crawl-run.mapper.js';

describe('CrawlRunMapper', () => {
  it('maps a validated SQLite row into the domain record', () => {
    expect(new CrawlRunMapper().toDomain({
      id: '11111111-1111-4111-8111-111111111111',
      started_at: '2026-07-13T12:00:00.000Z',
      finished_at: null,
      input_file: 'products.xlsx',
      total_urls: 3,
      successes: 0,
      failures: 0,
      status: 'running',
    })).toEqual({
      id: '11111111-1111-4111-8111-111111111111',
      startedAt: '2026-07-13T12:00:00.000Z',
      finishedAt: null,
      inputFile: 'products.xlsx',
      totalUrls: 3,
      successes: 0,
      failures: 0,
      status: 'running',
    });
  });
});
