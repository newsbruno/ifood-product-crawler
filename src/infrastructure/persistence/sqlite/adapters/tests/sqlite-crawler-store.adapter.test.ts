import { describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

import type { CreateCrawlRunInput } from '../../../../../application/persistence/schemas/create-crawl-run-input.schema.js';
import type { RecordCrawlAttemptInput } from '../../../../../application/persistence/schemas/record-crawl-attempt-input.schema.js';
import { CrawlAttemptSequenceError } from '../../../../../application/persistence/errors/crawl-attempt-sequence.error.js';
import { CrawlJobFinalizationError } from '../../../../../application/persistence/errors/crawl-job-finalization.error.js';
import { CrawlRunNotFoundError } from '../../../../../application/persistence/errors/crawl-run-not-found.error.js';
import { CrawlRunStateConflictError } from '../../../../../application/persistence/errors/crawl-run-state-conflict.error.js';
import { CrawlRunInterruptionError } from '../../../../../application/persistence/errors/crawl-run-interruption.error.js';
import { CrawlJobNotFoundError } from '../../../../../application/persistence/errors/crawl-job-not-found.error.js';
import { CrawlJobStateConflictError } from '../../../../../application/persistence/errors/crawl-job-state-conflict.error.js';
import { FileSystemMigrationSource } from '../../migrations/file-system-migration-source.js';
import { SqliteMigrationRunner } from '../../migrations/sqlite-migration-runner.js';
import { SqliteCrawlerStoreAdapter } from '../sqlite-crawler-store.adapter.js';
import { SqliteDatabaseAdapter } from '../sqlite-database.adapter.js';
import type { EpochClock } from '../../../../../application/interfaces/epoch-clock.interface.js';

class FixedEpochClock implements EpochClock {
  now(): number {
    return Date.parse('2026-07-13T12:00:00.000Z');
  }
}

const runId = '11111111-1111-4111-8111-111111111111';
const firstJobId = '22222222-2222-4222-8222-222222222222';
const invalidJobId = '33333333-3333-4333-8333-333333333333';
const secondJobId = '44444444-4444-4444-8444-444444444444';
const firstAttemptId = '66666666-6666-4666-8666-666666666666';
const secondAttemptId = '77777777-7777-4777-8777-777777777777';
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
        id: firstJobId,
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
        jobId: firstJobId,
        duplicateOfRowNumber: null,
      },
      {
        rowNumber: 3,
        rawUrl: productUrl,
        normalizedUrl: productUrl,
        jobId: firstJobId,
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

function createTwoPendingJobsRunInput(): CreateCrawlRunInput {
  const input = createRunInput();
  input.totalUrls = 4;
  input.jobs.splice(1, 0, {
    id: secondJobId,
    rowNumber: 3,
    rawUrl: 'https://example.com/product?item=2',
    normalizedUrl: 'https://example.com/product?item=2',
    urlHash: 'c'.repeat(64),
    status: 'pending',
    lastErrorCode: null,
    lastErrorMessage: null,
  });
  input.inputRows = [
    input.inputRows[0]!,
    {
      rowNumber: 3,
      rawUrl: 'https://example.com/product?item=2',
      normalizedUrl: 'https://example.com/product?item=2',
      jobId: secondJobId,
      duplicateOfRowNumber: null,
    },
    {
      rowNumber: 4,
      rawUrl: productUrl,
      normalizedUrl: productUrl,
      jobId: firstJobId,
      duplicateOfRowNumber: 2,
    },
    {
      ...input.inputRows[2]!,
      rowNumber: 5,
    },
  ];
  input.jobs[2]!.rowNumber = 5;
  return input;
}

function createRetryingAttemptInput(): RecordCrawlAttemptInput {
  return {
    id: firstAttemptId,
    runId,
    jobId: firstJobId,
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
  };
}

function createSuccessfulAttemptInput(): RecordCrawlAttemptInput {
  return {
    id: secondAttemptId,
    runId,
    jobId: firstJobId,
    startedAt: '2026-07-13T12:01:04.000Z',
    finishedAt: '2026-07-13T12:01:05.500Z',
    recordedAt: '2026-07-13T12:01:05.500Z',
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
  };
}

function createStoppingFailureAttemptInput(): RecordCrawlAttemptInput {
  const input = createRetryingAttemptInput();
  input.attempt.retryDecision = {
    retry: false,
    reason: 'ATTEMPT_LIMIT_REACHED',
  };
  input.attempt.retryDelay = null;
  return input;
}

describe('SqliteCrawlerStoreAdapter', () => {
  it('creates a run, unique jobs, and every input-row mapping transactionally', () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);

    try {
      const result = store.createRun(createRunInput());

      expect(result.run).toEqual({
        id: runId,
        startedAt: '2026-07-13T12:00:00.000Z',
        finishedAt: null,
        inputFile: 'products.xlsx',
        totalUrls: 3,
        successes: 0,
        failures: 1,
        status: 'running',
      });
      expect(result.jobs).toHaveLength(2);
      expect(result.jobs).toMatchObject([
        {
          id: firstJobId,
          rowNumber: 2,
          status: 'pending',
          attempts: 0,
          lastErrorCode: null,
        },
        {
          id: invalidJobId,
          rowNumber: 4,
          status: 'failed_permanent',
          attempts: 0,
          lastErrorCode: 'INVALID_URL',
        },
      ]);
      expect(result.inputRows).toMatchObject([
        { rowNumber: 2, jobId: firstJobId, duplicateOfRowNumber: null },
        { rowNumber: 3, jobId: firstJobId, duplicateOfRowNumber: 2 },
        { rowNumber: 4, jobId: invalidJobId, duplicateOfRowNumber: null },
      ]);
    } finally {
      database.close();
    }
  });

  it('finds persisted records through mapped domain types', () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);

    try {
      store.createRun(createRunInput());

      expect(store.findRunById(runId)?.status).toBe('running');
      expect(store.listJobsByRunId(runId).map((job) => job.rowNumber)).toEqual([
        2, 4,
      ]);
      expect(
        store.listInputRowsByRunId(runId).map((row) => row.rowNumber),
      ).toEqual([2, 3, 4]);
    } finally {
      database.close();
    }
  });

  it('rolls back the complete run when a database constraint fails', () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);
    const input = createRunInput();
    input.jobs[1]!.urlHash = input.jobs[0]!.urlHash;

    try {
      expect(() => store.createRun(input)).toThrow();
      expect(store.findRunById(runId)).toBeNull();
      expect(store.listJobsByRunId(runId)).toEqual([]);
      expect(store.listInputRowsByRunId(runId)).toEqual([]);
    } finally {
      database.close();
    }
  });

  it('rejects creating the same run twice', () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);

    try {
      store.createRun(createRunInput());

      expect(() => store.createRun(createRunInput())).toThrow();
      expect(store.listJobsByRunId(runId)).toHaveLength(2);
      expect(store.listInputRowsByRunId(runId)).toHaveLength(3);
    } finally {
      database.close();
    }
  });

  it('claims pending jobs in row order and skips permanent failures', () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);

    try {
      store.createRun(createTwoPendingJobsRunInput());

      const firstClaim = store.claimNextJob({
        runId,
        claimedAt: '2026-07-13T12:01:00.000Z',
      });
      const secondClaim = store.claimNextJob({
        runId,
        claimedAt: '2026-07-13T12:02:00.000Z',
      });

      expect(firstClaim).toMatchObject({
        id: firstJobId,
        status: 'processing',
        updatedAt: '2026-07-13T12:01:00.000Z',
      });
      expect(secondClaim).toMatchObject({
        id: secondJobId,
        status: 'processing',
        updatedAt: '2026-07-13T12:02:00.000Z',
      });
      expect(
        store.claimNextJob({
          runId,
          claimedAt: '2026-07-13T12:03:00.000Z',
        }),
      ).toBeNull();
      expect(store.findJobById(runId, invalidJobId)?.status).toBe(
        'failed_permanent',
      );
    } finally {
      database.close();
    }
  });

  it('groups claims by merchant URL before row order', () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);
    const merchantBFirstJobId = '88888888-8888-4888-8888-888888888888';
    const merchantAJobId = '99999999-9999-4999-8999-999999999999';
    const merchantBSecondJobId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const merchantBFirstUrl =
      'https://www.ifood.com.br/delivery/cidade/loja-b/bbbb?item=1';
    const merchantAUrl =
      'https://www.ifood.com.br/delivery/cidade/loja-a/aaaa?item=2';
    const merchantBSecondUrl =
      'https://www.ifood.com.br/delivery/cidade/loja-b/bbbb?item=3';

    try {
      store.createRun({
        id: runId,
        inputFile: 'products.xlsx',
        startedAt: '2026-07-13T12:00:00.000Z',
        totalUrls: 3,
        jobs: [
          {
            id: merchantBFirstJobId,
            rowNumber: 2,
            rawUrl: merchantBFirstUrl,
            normalizedUrl: merchantBFirstUrl,
            urlHash: 'c'.repeat(64),
            status: 'pending',
            lastErrorCode: null,
            lastErrorMessage: null,
          },
          {
            id: merchantAJobId,
            rowNumber: 3,
            rawUrl: merchantAUrl,
            normalizedUrl: merchantAUrl,
            urlHash: 'd'.repeat(64),
            status: 'pending',
            lastErrorCode: null,
            lastErrorMessage: null,
          },
          {
            id: merchantBSecondJobId,
            rowNumber: 4,
            rawUrl: merchantBSecondUrl,
            normalizedUrl: merchantBSecondUrl,
            urlHash: 'e'.repeat(64),
            status: 'pending',
            lastErrorCode: null,
            lastErrorMessage: null,
          },
        ],
        inputRows: [
          {
            rowNumber: 2,
            rawUrl: merchantBFirstUrl,
            normalizedUrl: merchantBFirstUrl,
            jobId: merchantBFirstJobId,
            duplicateOfRowNumber: null,
          },
          {
            rowNumber: 3,
            rawUrl: merchantAUrl,
            normalizedUrl: merchantAUrl,
            jobId: merchantAJobId,
            duplicateOfRowNumber: null,
          },
          {
            rowNumber: 4,
            rawUrl: merchantBSecondUrl,
            normalizedUrl: merchantBSecondUrl,
            jobId: merchantBSecondJobId,
            duplicateOfRowNumber: null,
          },
        ],
      });

      const claimedIds = [1, 2, 3].map(
        (minute) =>
          store.claimNextJob({
            runId,
            claimedAt: `2026-07-13T12:0${minute}:00.000Z`,
          })?.id,
      );

      expect(claimedIds).toEqual([
        merchantAJobId,
        merchantBFirstJobId,
        merchantBSecondJobId,
      ]);
    } finally {
      database.close();
    }
  });

  it('does not claim the same job through separate database connections', () => {
    const directory = mkdtempSync(join(tmpdir(), 'crawler-store-'));
    const databasePath = join(directory, 'crawler.sqlite');
    const firstDatabase = new SqliteDatabaseAdapter({
      databasePath,
      busyTimeoutMs: 5_000,
    });
    new SqliteMigrationRunner(
      databasePath,
      firstDatabase,
      new FileSystemMigrationSource('database/sqlite/migrations'),
      new FixedEpochClock(),
    ).migrate();
    const secondDatabase = new SqliteDatabaseAdapter({
      databasePath,
      busyTimeoutMs: 5_000,
    });
    const firstStore = new SqliteCrawlerStoreAdapter(firstDatabase);
    const secondStore = new SqliteCrawlerStoreAdapter(secondDatabase);

    try {
      firstStore.createRun(createTwoPendingJobsRunInput());

      const firstClaim = firstStore.claimNextJob({
        runId,
        claimedAt: '2026-07-13T12:01:00.000Z',
      });
      const secondClaim = secondStore.claimNextJob({
        runId,
        claimedAt: '2026-07-13T12:01:01.000Z',
      });

      expect(firstClaim?.id).toBe(firstJobId);
      expect(secondClaim?.id).toBe(secondJobId);
    } finally {
      secondDatabase.close();
      firstDatabase.close();
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('releases only processing jobs so they can be claimed again', () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);

    try {
      store.createRun(createRunInput());
      const claimedJob = store.claimNextJob({
        runId,
        claimedAt: '2026-07-13T12:01:00.000Z',
      });

      const releasedJob = store.releaseJob({
        runId,
        jobId: claimedJob!.id,
        releasedAt: '2026-07-13T12:02:00.000Z',
      });

      expect(releasedJob).toMatchObject({
        id: firstJobId,
        status: 'pending',
        updatedAt: '2026-07-13T12:02:00.000Z',
      });
      expect(
        store.claimNextJob({
          runId,
          claimedAt: '2026-07-13T12:03:00.000Z',
        })?.id,
      ).toBe(firstJobId);
    } finally {
      database.close();
    }
  });

  it('rejects releasing a job that is not processing', () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);

    try {
      store.createRun(createRunInput());

      expect(() =>
        store.releaseJob({
          runId,
          jobId: firstJobId,
          releasedAt: '2026-07-13T12:01:00.000Z',
        }),
      ).toThrow(CrawlJobStateConflictError);
      expect(store.findJobById(runId, firstJobId)?.status).toBe('pending');
    } finally {
      database.close();
    }
  });

  it('rejects releasing a job outside the selected run', () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);

    try {
      store.createRun(createRunInput());

      expect(() =>
        store.releaseJob({
          runId: '55555555-5555-4555-8555-555555555555',
          jobId: firstJobId,
          releasedAt: '2026-07-13T12:01:00.000Z',
        }),
      ).toThrow(CrawlJobNotFoundError);
    } finally {
      database.close();
    }
  });

  it('records sequential attempts and updates job diagnostics transactionally', () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);

    try {
      store.createRun(createRunInput());
      store.claimNextJob({
        runId,
        claimedAt: '2026-07-13T12:00:30.000Z',
      });

      const retryingAttempt = store.recordAttempt(createRetryingAttemptInput());

      expect(retryingAttempt).toMatchObject({
        id: firstAttemptId,
        attemptNumber: 1,
        retryDelay: { durationMs: 1_250, source: 'backoff' },
        outcomeKind: 'failure',
        errorCode: 'NETWORK',
        retryDecisionReason: 'RETRY_ALLOWED',
      });
      expect(store.findJobById(runId, firstJobId)).toMatchObject({
        status: 'processing',
        attempts: 1,
        lastErrorCode: 'NETWORK',
        lastErrorMessage: 'Connection reset',
      });

      store.recordAttempt(createSuccessfulAttemptInput());

      expect(store.listAttemptsByJobId(runId, firstJobId)).toMatchObject([
        { id: firstAttemptId, attemptNumber: 1, outcomeKind: 'failure' },
        { id: secondAttemptId, attemptNumber: 2, outcomeKind: 'success' },
      ]);
      expect(store.findJobById(runId, firstJobId)).toMatchObject({
        status: 'processing',
        attempts: 2,
        lastErrorCode: null,
        lastErrorMessage: null,
      });
    } finally {
      database.close();
    }
  });

  it('rejects attempts for jobs that are not processing', () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);

    try {
      store.createRun(createRunInput());

      expect(() =>
        store.recordAttempt(createRetryingAttemptInput()),
      ).toThrow(CrawlJobStateConflictError);
      expect(store.listAttemptsByJobId(runId, firstJobId)).toEqual([]);
      expect(store.findJobById(runId, firstJobId)?.attempts).toBe(0);
    } finally {
      database.close();
    }
  });

  it('rejects non-sequential attempts without changing stored state', () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);
    const input = createRetryingAttemptInput();
    input.attempt.attemptNumber = 2;

    try {
      store.createRun(createRunInput());
      store.claimNextJob({
        runId,
        claimedAt: '2026-07-13T12:00:30.000Z',
      });

      expect(() => store.recordAttempt(input)).toThrow(
        CrawlAttemptSequenceError,
      );
      expect(store.listAttemptsByJobId(runId, firstJobId)).toEqual([]);
      expect(store.findJobById(runId, firstJobId)?.attempts).toBe(0);
    } finally {
      database.close();
    }
  });

  it('finalizes a successful product and completes duplicate-aware run totals', () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);

    try {
      store.createRun(createRunInput());
      store.claimNextJob({
        runId,
        claimedAt: '2026-07-13T12:00:30.000Z',
      });
      store.recordAttempt(createRetryingAttemptInput());
      const successfulAttempt = createSuccessfulAttemptInput();
      store.recordAttempt(successfulAttempt);

      const result = store.finalizeJob({
        runId,
        jobId: firstJobId,
        attemptId: secondAttemptId,
        finalizedAt: '2026-07-13T12:01:06.000Z',
        outcome: successfulAttempt.attempt.outcome,
      });

      expect(result.job).toMatchObject({
        id: firstJobId,
        status: 'success',
        attempts: 2,
        lastErrorCode: null,
      });
      expect(result.product).toMatchObject({
        jobId: firstJobId,
        result: {
          title: 'Example product',
          status: 'success',
          error_message: null,
        },
      });
      expect(result.run).toMatchObject({
        successes: 2,
        failures: 1,
        status: 'completed',
        finishedAt: '2026-07-13T12:01:06.000Z',
      });
      expect(() =>
        store.finalizeJob({
          runId,
          jobId: firstJobId,
          attemptId: secondAttemptId,
          finalizedAt: '2026-07-13T12:01:07.000Z',
          outcome: successfulAttempt.attempt.outcome,
        }),
      ).toThrow(CrawlJobStateConflictError);
    } finally {
      database.close();
    }
  });

  it('finalizes a retryable terminal failure without creating success', () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);
    const failedAttempt = createStoppingFailureAttemptInput();

    try {
      store.createRun(createRunInput());
      store.claimNextJob({
        runId,
        claimedAt: '2026-07-13T12:00:30.000Z',
      });
      store.recordAttempt(failedAttempt);

      const result = store.finalizeJob({
        runId,
        jobId: firstJobId,
        attemptId: firstAttemptId,
        finalizedAt: '2026-07-13T12:01:03.000Z',
        outcome: failedAttempt.attempt.outcome,
      });

      expect(result.job).toMatchObject({
        status: 'failed_retryable',
        attempts: 1,
        lastErrorCode: 'NETWORK',
      });
      expect(result.product.result).toMatchObject({
        status: 'error',
        error_message: 'Connection reset',
      });
      expect(result.run).toMatchObject({
        successes: 0,
        failures: 3,
        status: 'completed',
      });
    } finally {
      database.close();
    }
  });

  it('rolls back finalization while the latest attempt still allows retry', () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);
    const retryingAttempt = createRetryingAttemptInput();

    try {
      store.createRun(createRunInput());
      store.claimNextJob({
        runId,
        claimedAt: '2026-07-13T12:00:30.000Z',
      });
      store.recordAttempt(retryingAttempt);

      expect(() =>
        store.finalizeJob({
          runId,
          jobId: firstJobId,
          attemptId: firstAttemptId,
          finalizedAt: '2026-07-13T12:01:03.000Z',
          outcome: retryingAttempt.attempt.outcome,
        }),
      ).toThrow(CrawlJobFinalizationError);
      expect(store.findProductByJobId(runId, firstJobId)).toBeNull();
      expect(store.findJobById(runId, firstJobId)?.status).toBe('processing');
      expect(store.findRunById(runId)).toMatchObject({
        successes: 0,
        failures: 1,
        status: 'running',
      });
    } finally {
      database.close();
    }
  });

  it('rolls back finalization when its timestamp predates the attempt', () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);
    const failedAttempt = createStoppingFailureAttemptInput();

    try {
      store.createRun(createRunInput());
      store.claimNextJob({
        runId,
        claimedAt: '2026-07-13T12:00:30.000Z',
      });
      store.recordAttempt(failedAttempt);

      expect(() =>
        store.finalizeJob({
          runId,
          jobId: firstJobId,
          attemptId: firstAttemptId,
          finalizedAt: '2026-07-13T12:01:01.000Z',
          outcome: failedAttempt.attempt.outcome,
        }),
      ).toThrow(CrawlJobFinalizationError);
      expect(store.findProductByJobId(runId, firstJobId)).toBeNull();
      expect(store.findJobById(runId, firstJobId)?.status).toBe('processing');
    } finally {
      database.close();
    }
  });

  it('recovers only stale processing jobs and preserves attempt history', () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);

    try {
      store.createRun(createTwoPendingJobsRunInput());
      store.claimNextJob({
        runId,
        claimedAt: '2026-07-13T12:00:30.000Z',
      });
      store.recordAttempt(createRetryingAttemptInput());
      store.claimNextJob({
        runId,
        claimedAt: '2026-07-13T12:10:00.000Z',
      });

      const result = store.resumeRun({
        runId,
        staleBefore: '2026-07-13T12:05:00.000Z',
        resumedAt: '2026-07-13T12:11:00.000Z',
      });

      expect(result.run.status).toBe('running');
      expect(result.pendingJobCount).toBe(1);
      expect(result.recoveredJobs).toMatchObject([
        {
          id: firstJobId,
          status: 'pending',
          attempts: 1,
          lastErrorCode: 'NETWORK',
          updatedAt: '2026-07-13T12:11:00.000Z',
        },
      ]);
      expect(store.findJobById(runId, secondJobId)?.status).toBe('processing');
      expect(store.findJobById(runId, invalidJobId)?.status).toBe(
        'failed_permanent',
      );
      expect(
        store.claimNextJob({
          runId,
          claimedAt: '2026-07-13T12:12:00.000Z',
        }),
      ).toMatchObject({ id: firstJobId, status: 'processing', attempts: 1 });
    } finally {
      database.close();
    }
  });

  it('re-sweeps failed_retryable jobs and upserts their product on resume', () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);

    try {
      store.createRun(createTwoPendingJobsRunInput());
      store.claimNextJob({ runId, claimedAt: '2026-07-13T12:00:30.000Z' });
      store.recordFinalAttempt(createStoppingFailureAttemptInput());

      expect(store.findJobById(runId, firstJobId)?.status).toBe(
        'failed_retryable',
      );
      expect(store.findProductByJobId(runId, firstJobId)?.result.status).toBe(
        'error',
      );

      store.interruptRun({
        runId,
        interruptedAt: '2026-07-13T12:01:30.000Z',
      });

      const result = store.resumeRun({
        runId,
        staleBefore: '2026-07-13T12:05:00.000Z',
        resumedAt: '2026-07-13T12:10:00.000Z',
      });

      expect(result.recoveredJobs).toMatchObject([
        { id: firstJobId, status: 'pending', attempts: 1 },
      ]);
      expect(store.findJobById(runId, firstJobId)?.status).toBe('pending');
      expect(store.findJobById(runId, invalidJobId)?.status).toBe(
        'failed_permanent',
      );

      store.claimNextJob({ runId, claimedAt: '2026-07-13T12:11:00.000Z' });
      const success = store.recordFinalAttempt(createSuccessfulAttemptInput());

      expect(success.job.status).toBe('success');
      expect(store.findProductByJobId(runId, firstJobId)?.result).toMatchObject({
        status: 'success',
        title: 'Example product',
      });
    } finally {
      database.close();
    }
  });

  it('resumes an interrupted run as running', () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);

    try {
      store.createRun(createRunInput());
      database.run(
        `UPDATE runs SET status = 'interrupted', finished_at = ? WHERE id = ?`,
        ['2026-07-13T12:05:00.000Z', runId],
      );

      const result = store.resumeRun({
        runId,
        staleBefore: '2026-07-13T12:05:00.000Z',
        resumedAt: '2026-07-13T12:10:00.000Z',
      });

      expect(result.run).toMatchObject({
        status: 'running',
        finishedAt: null,
      });
      expect(result.pendingJobCount).toBe(1);
    } finally {
      database.close();
    }
  });

  it('rejects resuming a completed run', () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);

    try {
      store.createRun(createRunInput());
      store.claimNextJob({
        runId,
        claimedAt: '2026-07-13T12:00:30.000Z',
      });
      store.recordAttempt(createRetryingAttemptInput());
      const successfulAttempt = createSuccessfulAttemptInput();
      store.recordAttempt(successfulAttempt);
      store.finalizeJob({
        runId,
        jobId: firstJobId,
        attemptId: secondAttemptId,
        finalizedAt: '2026-07-13T12:01:06.000Z',
        outcome: successfulAttempt.attempt.outcome,
      });

      expect(() =>
        store.resumeRun({
          runId,
          staleBefore: '2026-07-13T12:05:00.000Z',
          resumedAt: '2026-07-13T12:10:00.000Z',
        }),
      ).toThrow(CrawlRunStateConflictError);
      expect(
        store.claimNextJob({
          runId,
          claimedAt: '2026-07-13T12:11:00.000Z',
        }),
      ).toBeNull();
    } finally {
      database.close();
    }
  });

  it('rejects resuming an unknown run', () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);

    try {
      expect(() =>
        store.resumeRun({
          runId,
          staleBefore: '2026-07-13T12:05:00.000Z',
          resumedAt: '2026-07-13T12:10:00.000Z',
        }),
      ).toThrow(CrawlRunNotFoundError);
    } finally {
      database.close();
    }
  });

  it('records a stopping attempt and finalizes the product atomically', () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);
    const input = createSuccessfulAttemptInput();
    input.id = firstAttemptId;
    input.attempt.attemptNumber = 1;

    try {
      store.createRun(createRunInput());
      store.claimNextJob({
        runId,
        claimedAt: '2026-07-13T12:00:30.000Z',
      });

      const result = store.recordFinalAttempt(input);

      expect(store.listAttemptsByJobId(runId, firstJobId)).toHaveLength(1);
      expect(result.job).toMatchObject({ status: 'success', attempts: 1 });
      expect(result.product.result.status).toBe('success');
      expect(result.run.status).toBe('completed');
    } finally {
      database.close();
    }
  });

  it('rejects a retrying attempt from the atomic finalization operation', () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);

    try {
      store.createRun(createRunInput());
      store.claimNextJob({
        runId,
        claimedAt: '2026-07-13T12:00:30.000Z',
      });

      expect(() =>
        store.recordFinalAttempt(createRetryingAttemptInput()),
      ).toThrow('A final attempt cannot allow another retry.');
      expect(store.listAttemptsByJobId(runId, firstJobId)).toEqual([]);
      expect(store.findProductByJobId(runId, firstJobId)).toBeNull();
      expect(store.findJobById(runId, firstJobId)).toMatchObject({
        status: 'processing',
        attempts: 0,
      });
    } finally {
      database.close();
    }
  });

  it('interrupts a running run idempotently and blocks new claims', () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);

    try {
      store.createRun(createRunInput());

      const interrupted = store.interruptRun({
        runId,
        interruptedAt: '2026-07-13T12:05:00.000Z',
      });
      const repeated = store.interruptRun({
        runId,
        interruptedAt: '2026-07-13T12:06:00.000Z',
      });

      expect(interrupted).toMatchObject({
        status: 'interrupted',
        finishedAt: '2026-07-13T12:05:00.000Z',
      });
      expect(repeated).toEqual(interrupted);
      expect(
        store.claimNextJob({
          runId,
          claimedAt: '2026-07-13T12:07:00.000Z',
        }),
      ).toBeNull();
    } finally {
      database.close();
    }
  });

  it('rejects an interruption timestamp before the run start', () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);

    try {
      store.createRun(createRunInput());

      expect(() =>
        store.interruptRun({
          runId,
          interruptedAt: '2026-07-13T11:59:59.000Z',
        }),
      ).toThrow(CrawlRunInterruptionError);
      expect(store.findRunById(runId)?.status).toBe('running');
    } finally {
      database.close();
    }
  });

  it('rejects interrupting a terminal run', () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);

    try {
      store.createRun(createRunInput());
      database.run(
        `UPDATE runs SET status = 'completed', finished_at = ? WHERE id = ?`,
        ['2026-07-13T12:05:00.000Z', runId],
      );

      expect(() =>
        store.interruptRun({
          runId,
          interruptedAt: '2026-07-13T12:06:00.000Z',
        }),
      ).toThrow(CrawlRunStateConflictError);
    } finally {
      database.close();
    }
  });
});
