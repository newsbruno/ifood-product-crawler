import { describe, expect, it } from 'vitest';

import type { ProductCrawlOutcome } from '../../../domain/product-crawl-outcome.schema.js';
import type { RetryDecision } from '../../../domain/retry-decision.schema.js';
import type { EpochClock } from '../../interfaces/epoch-clock.interface.js';
import type { CreateCrawlRunInput } from '../../persistence/schemas/create-crawl-run-input.schema.js';
import { SqliteCrawlerStoreAdapter } from '../../../infrastructure/persistence/sqlite/adapters/sqlite-crawler-store.adapter.js';
import { SqliteDatabaseAdapter } from '../../../infrastructure/persistence/sqlite/adapters/sqlite-database.adapter.js';
import { FileSystemMigrationSource } from '../../../infrastructure/persistence/sqlite/migrations/file-system-migration-source.js';
import { SqliteMigrationRunner } from '../../../infrastructure/persistence/sqlite/migrations/sqlite-migration-runner.js';
import { BuildCrawlRunReport } from '../build-crawl-run-report.js';
import { CrawlRunReportNotReadyError } from '../errors/crawl-run-report-not-ready.error.js';

class FixedEpochClock implements EpochClock {
  now(): number {
    return Date.parse('2026-07-13T12:00:00.000Z');
  }
}

const runId = '11111111-1111-4111-8111-111111111111';
const productJobId = '22222222-2222-4222-8222-222222222222';
const invalidJobId = '33333333-3333-4333-8333-333333333333';
const firstAttemptId = '44444444-4444-4444-8444-444444444444';
const secondAttemptId = '55555555-5555-4555-8555-555555555555';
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

function createRunInput(): CreateCrawlRunInput {
  return {
    id: runId,
    inputFile: 'products.xlsx',
    startedAt: '2026-07-13T12:00:00.000Z',
    totalUrls: 3,
    jobs: [
      {
        id: productJobId,
        rowNumber: 2,
        rawUrl: productUrl,
        normalizedUrl: productUrl,
        urlHash: 'a'.repeat(64),
        status: 'pending',
        lastErrorCode: null,
        lastErrorMessage: null,
      },
      {
        id: invalidJobId,
        rowNumber: 4,
        rawUrl: 'invalid-url',
        normalizedUrl: null,
        urlHash: 'b'.repeat(64),
        status: 'failed_permanent',
        lastErrorCode: 'INVALID_URL',
        lastErrorMessage: 'URL is invalid',
      },
    ],
    inputRows: [
      {
        rowNumber: 2,
        rawUrl: productUrl,
        normalizedUrl: productUrl,
        jobId: productJobId,
        duplicateOfRowNumber: null,
      },
      {
        rowNumber: 3,
        rawUrl: productUrl,
        normalizedUrl: productUrl,
        jobId: productJobId,
        duplicateOfRowNumber: 2,
      },
      {
        rowNumber: 4,
        rawUrl: 'invalid-url',
        normalizedUrl: null,
        jobId: invalidJobId,
        duplicateOfRowNumber: null,
      },
    ],
  };
}

describe('BuildCrawlRunReport', () => {
  it('builds a partial snapshot for a run still in progress', () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);

    try {
      store.createRun(createRunInput());

      const report = new BuildCrawlRunReport(store).execute({
        runId,
        allowPartial: true,
        asOf: '2026-07-13T12:05:00.000Z',
      });

      expect(report.summary.status).toBe('running');
      expect(report.summary.finished_at).toBe('2026-07-13T12:05:00.000Z');
      expect(report.summary.elapsed_ms).toBe(300_000);
      expect(report.rows).toHaveLength(3);
      expect(report.rows[0]).toMatchObject({
        status: 'error',
        error_message: 'Not processed yet',
      });
    } finally {
      database.close();
    }
  });

  it('rebuilds duplicate-aware rows and auditable metrics from SQLite', () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);

    try {
      store.createRun(createRunInput());
      store.claimNextJob({
        runId,
        claimedAt: '2026-07-13T12:00:30.000Z',
      });
      store.recordAttempt({
        id: firstAttemptId,
        runId,
        jobId: productJobId,
        startedAt: '2026-07-13T12:01:00.000Z',
        finishedAt: '2026-07-13T12:01:02.000Z',
        recordedAt: '2026-07-13T12:01:02.000Z',
        attempt: {
          attemptNumber: 1,
          durationMs: 2_000,
          retryDelay: { durationMs: 1_250, source: 'backoff' },
          diagnostics: {
            requestedUrl: productUrl,
            finalUrl: null,
            documentStatus: null,
            itemResponseStatus: null,
            itemResponseState: 'not_started',
            retryAfter: null,
          },
          retryDecision: { retry: true, reason: 'RETRY_ALLOWED' },
          outcome: {
            kind: 'failure',
            result: {
              title: null,
              normal_price: null,
              discount_price: null,
              product_url: productUrl,
              image_url: null,
              status: 'error',
              error_message: 'Connection reset',
            },
            error: {
              code: 'NETWORK',
              retryable: true,
              message: 'Connection reset',
            },
          },
        },
      });
      store.recordFinalAttempt({
        id: secondAttemptId,
        runId,
        jobId: productJobId,
        startedAt: '2026-07-13T12:01:04.000Z',
        finishedAt: '2026-07-13T12:01:05.500Z',
        recordedAt: '2026-07-13T12:01:06.000Z',
        attempt: {
          attemptNumber: 2,
          durationMs: 1_500,
          retryDelay: null,
          diagnostics: {
            requestedUrl: productUrl,
            finalUrl: productUrl,
            documentStatus: 200,
            itemResponseStatus: 200,
            itemResponseState: 'received',
            retryAfter: null,
          },
          retryDecision: { retry: false, reason: 'SUCCESS' },
          outcome: {
            kind: 'success',
            result: {
              title: 'Example product',
              normal_price: 'R$ 10,00',
              discount_price: null,
              product_url: productUrl,
              image_url: null,
              status: 'success',
              error_message: null,
            },
          },
        },
      });

      const report = new BuildCrawlRunReport(store).execute({ runId });

      expect(report.rows).toHaveLength(3);
      expect(report.rows[0]).toMatchObject({
        row_number: 2,
        title: 'Example product',
        status: 'success',
      });
      expect(report.rows[1]).toMatchObject({
        row_number: 3,
        duplicate_of_row_number: 2,
        title: 'Example product',
      });
      expect(report.rows[2]).toMatchObject({
        row_number: 4,
        product_url: 'invalid-url',
        status: 'error',
        error_message: 'URL is invalid',
      });
      expect(report.summary).toMatchObject({
        total_input: 3,
        total_unique: 2,
        processed: 3,
        successes: 2,
        failures: 1,
        total_attempts: 2,
        retry_count: 1,
        elapsed_ms: 65_500,
        average_job_duration_ms: 4_750,
        median_job_duration_ms: 4_750,
        p95_job_duration_ms: 4_750,
        failures_by_error_code: { INVALID_URL: 1 },
        failures_by_http_status: { UNKNOWN: 1 },
      });
      expect(report.summary.success_rate).toBeCloseTo(200 / 3);
    } finally {
      database.close();
    }
  });

  it('separates resolution, extraction and block metrics by terminal outcome', () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);
    const metricsRunId = '66666666-6666-4666-8666-666666666666';
    const successJobId = '77777777-7777-4777-8777-777777777777';
    const unavailableJobId = '88888888-8888-4888-8888-888888888888';
    const blockedJobId = '99999999-9999-4999-8999-999999999999';
    const metricsInvalidJobId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const urls = {
      success: 'https://example.com/a?item=1',
      unavailable: 'https://example.com/b?item=2',
      blocked: 'https://example.com/c?item=3',
    };
    const job = (id: string, rowNumber: number, url: string) => ({
      id,
      rowNumber,
      rawUrl: url,
      normalizedUrl: url,
      urlHash: String(rowNumber).repeat(64).slice(0, 64),
      status: 'pending' as const,
      lastErrorCode: null,
      lastErrorMessage: null,
    });
    const inputRow = (rowNumber: number, url: string, jobId: string) => ({
      rowNumber,
      rawUrl: url,
      normalizedUrl: url,
      jobId,
      duplicateOfRowNumber: null,
    });
    const finalize = (
      attemptId: string,
      jobId: string,
      outcome: ProductCrawlOutcome,
      retryDecision: RetryDecision,
    ) => {
      store.claimNextJob({
        runId: metricsRunId,
        claimedAt: '2026-07-13T12:00:30.000Z',
      });
      store.recordFinalAttempt({
        id: attemptId,
        runId: metricsRunId,
        jobId,
        startedAt: '2026-07-13T12:01:00.000Z',
        finishedAt: '2026-07-13T12:01:01.000Z',
        recordedAt: '2026-07-13T12:01:01.000Z',
        attempt: {
          attemptNumber: 1,
          durationMs: 1_000,
          retryDelay: null,
          diagnostics: {
            requestedUrl: urls.success,
            finalUrl: null,
            documentStatus: 200,
            itemResponseStatus: null,
            itemResponseState: 'not_started',
            retryAfter: null,
          },
          retryDecision,
          outcome,
        },
      });
    };

    try {
      store.createRun({
        id: metricsRunId,
        inputFile: 'products.xlsx',
        startedAt: '2026-07-13T12:00:00.000Z',
        totalUrls: 4,
        jobs: [
          job(successJobId, 2, urls.success),
          job(unavailableJobId, 3, urls.unavailable),
          job(blockedJobId, 4, urls.blocked),
          {
            ...job(metricsInvalidJobId, 5, 'invalid-url'),
            normalizedUrl: null,
            status: 'failed_permanent' as const,
            lastErrorCode: 'INVALID_URL',
            lastErrorMessage: 'URL is invalid',
          },
        ],
        inputRows: [
          inputRow(2, urls.success, successJobId),
          inputRow(3, urls.unavailable, unavailableJobId),
          inputRow(4, urls.blocked, blockedJobId),
          { ...inputRow(5, 'invalid-url', metricsInvalidJobId), normalizedUrl: null },
        ],
      });

      finalize(
        'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        successJobId,
        {
          kind: 'success',
          result: {
            title: 'Example product',
            normal_price: 'R$ 10,00',
            discount_price: null,
            product_url: urls.success,
            image_url: null,
            status: 'success',
            error_message: null,
          },
        },
        { retry: false, reason: 'SUCCESS' },
      );
      finalize(
        'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        unavailableJobId,
        {
          kind: 'failure',
          result: {
            title: null,
            normal_price: null,
            discount_price: null,
            product_url: urls.unavailable,
            image_url: null,
            status: 'unavailable',
            error_message: 'Produto indisponível',
          },
          error: {
            code: 'UNAVAILABLE',
            retryable: false,
            message: 'Produto indisponível',
          },
        },
        { retry: false, reason: 'NON_RETRYABLE_ERROR' },
      );
      finalize(
        'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
        blockedJobId,
        {
          kind: 'failure',
          result: {
            title: null,
            normal_price: null,
            discount_price: null,
            product_url: urls.blocked,
            image_url: null,
            status: 'error',
            error_message: 'Acesso bloqueado',
          },
          error: {
            code: 'BLOCKED',
            retryable: true,
            message: 'Acesso bloqueado',
          },
        },
        { retry: false, reason: 'ATTEMPT_LIMIT_REACHED' },
      );

      const report = new BuildCrawlRunReport(store).execute({
        runId: metricsRunId,
      });

      expect(report.summary).toMatchObject({
        total_unique: 4,
        processed: 4,
        successes: 1,
        failures: 3,
        unavailable_count: 1,
        invalid_url_count: 1,
        blocked_unresolved_count: 1,
        resolved_count: 3,
        resolution_rate: 75,
        extraction_rate: 50,
        block_rate: 25,
      });
      expect(
        report.rows.map((row) => [row.row_number, row.status]),
      ).toEqual([
        [2, 'success'],
        [3, 'unavailable'],
        [4, 'error'],
        [5, 'error'],
      ]);
    } finally {
      database.close();
    }
  });

  it('rejects reports for runs that are not completed', () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);

    try {
      store.createRun(createRunInput());
      expect(() => new BuildCrawlRunReport(store).execute({ runId })).toThrow(
        CrawlRunReportNotReadyError,
      );
    } finally {
      database.close();
    }
  });
});
