import { describe, expect, it } from 'vitest';

import { persistedCrawlArgumentsSchema } from '../persisted-crawl-arguments.schema.js';

describe('persistedCrawlArgumentsSchema', () => {
  it('parses create arguments and coerces numeric values', () => {
    expect(
      persistedCrawlArgumentsSchema.parse({
        mode: 'create',
        filePath: 'products.xlsx',
        databasePath: 'data/crawler.sqlite',
        browserName: 'firefox',
        concurrency: '2',
        maxStarts: '1',
        intervalMs: '1000',
      }),
    ).toEqual({
      mode: 'create',
      filePath: 'products.xlsx',
      databasePath: 'data/crawler.sqlite',
      browserName: 'firefox',
      concurrency: 2,
      maxStarts: 1,
      intervalMs: 1000,
    });
  });

  it('parses resume arguments with stale recovery configuration', () => {
    expect(
      persistedCrawlArgumentsSchema.parse({
        mode: 'resume',
        runId: '11111111-1111-4111-8111-111111111111',
        databasePath: 'data/crawler.sqlite',
        browserName: 'chromium',
        concurrency: 3,
        maxStarts: 2,
        intervalMs: 1500,
        staleAfterMs: 300000,
      }),
    ).toMatchObject({
      mode: 'resume',
      concurrency: 3,
      staleAfterMs: 300000,
    });
  });

  it('rejects invalid resume identifiers and unsafe concurrency', () => {
    expect(
      persistedCrawlArgumentsSchema.safeParse({
        mode: 'resume',
        runId: 'invalid-run-id',
        databasePath: 'data/crawler.sqlite',
        browserName: 'firefox',
        concurrency: 11,
        maxStarts: 1,
        intervalMs: 1000,
        staleAfterMs: 300000,
      }).success,
    ).toBe(false);
  });
});
