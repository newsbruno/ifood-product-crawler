import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import type { EpochClock } from '../../interfaces/epoch-clock.interface.js';
import type { IdentifierGenerator } from '../../interfaces/identifier-generator.interface.js';
import type { UrlInputReader } from '../../interfaces/url-input-reader.interface.js';
import type { UrlInputReport } from '../../schemas/url-input-report.schema.js';
import { CrawlRunPreparationError } from '../errors/crawl-run-preparation.error.js';
import { PreparePersistedCrawlRun } from '../prepare-persisted-crawl-run.js';
import { Sha256StringHasher } from '../../../infrastructure/crypto/sha256-string-hasher.js';
import { XlsxUrlInputReader } from '../../../infrastructure/input/xlsx-url-input-reader.js';
import { SqliteCrawlerStoreAdapter } from '../../../infrastructure/persistence/sqlite/adapters/sqlite-crawler-store.adapter.js';
import { SqliteDatabaseAdapter } from '../../../infrastructure/persistence/sqlite/adapters/sqlite-database.adapter.js';
import { FileSystemMigrationSource } from '../../../infrastructure/persistence/sqlite/migrations/file-system-migration-source.js';
import { SqliteMigrationRunner } from '../../../infrastructure/persistence/sqlite/migrations/sqlite-migration-runner.js';

class StubUrlInputReader implements UrlInputReader {
  constructor(private readonly report: UrlInputReport) {}

  async read(): Promise<UrlInputReport> {
    return this.report;
  }
}

class FixedEpochClock implements EpochClock {
  now(): number {
    return Date.parse('2026-07-13T12:00:00.000Z');
  }
}

class SequenceIdentifierGenerator implements IdentifierGenerator {
  constructor(private readonly values: string[]) {}

  generate(): string {
    const value = this.values.shift();
    if (value === undefined) {
      throw new Error('Identifier was not configured');
    }
    return value;
  }
}

class CounterIdentifierGenerator implements IdentifierGenerator {
  private counter = 1;

  generate(): string {
    const suffix = this.counter.toString(16).padStart(12, '0');
    this.counter += 1;
    return `00000000-0000-4000-8000-${suffix}`;
  }
}

const runId = '11111111-1111-4111-8111-111111111111';
const validJobId = '22222222-2222-4222-8222-222222222222';
const invalidJobId = '33333333-3333-4333-8333-333333333333';
const productUrl = 'https://example.com/product?item=1';

function createDatabase(): SqliteDatabaseAdapter {
  const database = new SqliteDatabaseAdapter({
    databasePath: ':memory:',
    busyTimeoutMs: 5_000,
  });
  new SqliteMigrationRunner(
    ':memory:',
    database,
    new FileSystemMigrationSource('database/sqlite/migrations'),
    new FixedEpochClock(),
  ).migrate();
  return database;
}

function createInputReport(): UrlInputReport {
  return {
    sourceFile: 'products.xlsx',
    sheetName: 'Products',
    columnName: 'url',
    totalDataRows: 4,
    emptyRows: 1,
    validRows: 2,
    invalidRows: 1,
    duplicateRows: 1,
    uniqueUrls: 1,
    records: [
      {
        rowNumber: 2,
        rawValue: ` ${productUrl} `,
        normalizedUrl: productUrl,
        status: 'valid',
        duplicateOfRowNumber: null,
        errorMessage: null,
      },
      {
        rowNumber: 3,
        rawValue: productUrl,
        normalizedUrl: productUrl,
        status: 'valid',
        duplicateOfRowNumber: 2,
        errorMessage: null,
      },
      {
        rowNumber: 4,
        rawValue: 'invalid-url',
        normalizedUrl: null,
        status: 'invalid',
        duplicateOfRowNumber: null,
        errorMessage: 'URL is invalid',
      },
    ],
  };
}

describe('PreparePersistedCrawlRun', () => {
  it('persists unique jobs and maps every non-empty input row', async () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);
    const preparer = new PreparePersistedCrawlRun(
      new StubUrlInputReader(createInputReport()),
      store,
      new FixedEpochClock(),
      new SequenceIdentifierGenerator([runId, validJobId, invalidJobId]),
      new Sha256StringHasher(),
    );

    try {
      const result = await preparer.execute({ filePath: '/tmp/products.xlsx' });

      expect(result.persistence.run).toMatchObject({
        id: runId,
        totalUrls: 3,
        successes: 0,
        failures: 1,
        status: 'running',
      });
      expect(result.persistence.jobs).toMatchObject([
        {
          id: validJobId,
          rowNumber: 2,
          normalizedUrl: productUrl,
          status: 'pending',
        },
        {
          id: invalidJobId,
          rowNumber: 4,
          normalizedUrl: null,
          status: 'failed_permanent',
          lastErrorCode: 'INVALID_URL',
        },
      ]);
      expect(result.persistence.inputRows).toMatchObject([
        { rowNumber: 2, jobId: validJobId, duplicateOfRowNumber: null },
        { rowNumber: 3, jobId: validJobId, duplicateOfRowNumber: 2 },
        { rowNumber: 4, jobId: invalidJobId, duplicateOfRowNumber: null },
      ]);
      expect(result.persistence.jobs.every((job) =>
        /^[a-f0-9]{64}$/.test(job.urlHash),
      )).toBe(true);
    } finally {
      database.close();
    }
  });

  it('rejects a duplicate row that references an unknown primary row', async () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);
    const report = createInputReport();
    report.records = [
      {
        rowNumber: 3,
        rawValue: productUrl,
        normalizedUrl: productUrl,
        status: 'valid',
        duplicateOfRowNumber: 2,
        errorMessage: null,
      },
    ];
    const preparer = new PreparePersistedCrawlRun(
      new StubUrlInputReader(report),
      store,
      new FixedEpochClock(),
      new SequenceIdentifierGenerator([runId]),
      new Sha256StringHasher(),
    );

    try {
      await expect(
        preparer.execute({ filePath: '/tmp/products.xlsx' }),
      ).rejects.toThrow(CrawlRunPreparationError);
      expect(store.findRunById(runId)).toBeNull();
    } finally {
      database.close();
    }
  });

  it('prepares all 999 URLs from the supplied workbook', async () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);
    const preparer = new PreparePersistedCrawlRun(
      new XlsxUrlInputReader(),
      store,
      new FixedEpochClock(),
      new CounterIdentifierGenerator(),
      new Sha256StringHasher(),
    );

    try {
      const result = await preparer.execute({
        filePath: resolve('ifood_urls_padrao_item_1000 - JULHO.xlsx'),
      });

      expect(result.persistence.run).toMatchObject({
        totalUrls: 999,
        successes: 0,
        failures: 0,
        status: 'running',
      });
      expect(result.persistence.jobs).toHaveLength(999);
      expect(result.persistence.inputRows).toHaveLength(999);
      expect(result.persistence.jobs.every((job) => job.status === 'pending')).toBe(
        true,
      );
    } finally {
      database.close();
    }
  });
});
