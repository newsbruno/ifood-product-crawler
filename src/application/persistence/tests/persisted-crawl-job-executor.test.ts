import { describe, expect, it } from 'vitest';

import type { CreateCrawlRunInput } from '../schemas/create-crawl-run-input.schema.js';
import type { EpochClock } from '../../interfaces/epoch-clock.interface.js';
import type { IdentifierGenerator } from '../../interfaces/identifier-generator.interface.js';
import type { ProductCrawlRunner } from '../../interfaces/product-crawl-runner.interface.js';
import type { ProductCrawlRunnerOptions } from '../../interfaces/product-crawl-runner-options.interface.js';
import { PersistedCrawlJobExecutor } from '../persisted-crawl-job-executor.js';
import type { ProductCrawlAttempt } from '../../../domain/product-crawl-attempt.schema.js';
import {
  productCrawlExecutionSchema,
  type ProductCrawlExecution,
} from '../../../domain/product-crawl-execution.schema.js';
import { SqliteCrawlerStoreAdapter } from '../../../infrastructure/persistence/sqlite/adapters/sqlite-crawler-store.adapter.js';
import { SqliteDatabaseAdapter } from '../../../infrastructure/persistence/sqlite/adapters/sqlite-database.adapter.js';
import { FileSystemMigrationSource } from '../../../infrastructure/persistence/sqlite/migrations/file-system-migration-source.js';
import { SqliteMigrationRunner } from '../../../infrastructure/persistence/sqlite/migrations/sqlite-migration-runner.js';

class SequenceEpochClock implements EpochClock {
  constructor(private readonly values: number[]) {}

  now(): number {
    const value = this.values.shift();
    if (value === undefined) {
      throw new Error('Epoch clock value was not configured');
    }
    return value;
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

class ScriptedProductCrawlRunner implements ProductCrawlRunner {
  initialAttemptNumber: number | null = null;

  constructor(private readonly attempts: ProductCrawlAttempt[]) {}

  async execute(
    _url: string,
    options: ProductCrawlRunnerOptions = {},
  ): Promise<ProductCrawlExecution> {
    this.initialAttemptNumber = options.initialAttemptNumber ?? 1;
    for (const attempt of this.attempts) {
      await options.attemptObserver?.observe(attempt);
    }

    const finalAttempt = this.attempts.at(-1);
    if (finalAttempt === undefined) {
      throw new Error('A scripted attempt is required');
    }

    return productCrawlExecutionSchema.parse({
      totalDurationMs: this.attempts.reduce(
        (total, attempt) =>
          total + attempt.durationMs + (attempt.retryDelay?.durationMs ?? 0),
        0,
      ),
      attempts: this.attempts,
      outcome: finalAttempt.outcome,
    });
  }
}

class FixedMigrationClock implements EpochClock {
  now(): number {
    return Date.parse('2026-07-13T12:00:00.000Z');
  }
}

const runId = '11111111-1111-4111-8111-111111111111';
const jobId = '22222222-2222-4222-8222-222222222222';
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
    new FixedMigrationClock(),
  ).migrate();
  return database;
}

function createRunInput(): CreateCrawlRunInput {
  return {
    id: runId,
    inputFile: 'products.xlsx',
    startedAt: '2026-07-13T12:00:00.000Z',
    totalUrls: 1,
    jobs: [
      {
        id: jobId,
        rowNumber: 2,
        rawUrl: productUrl,
        normalizedUrl: productUrl,
        urlHash: 'a'.repeat(64),
        status: 'pending',
        lastErrorCode: null,
        lastErrorMessage: null,
      },
    ],
    inputRows: [
      {
        rowNumber: 2,
        rawUrl: productUrl,
        normalizedUrl: productUrl,
        jobId,
        duplicateOfRowNumber: null,
      },
    ],
  };
}

function createRetryingAttempt(): ProductCrawlAttempt {
  return {
    attemptNumber: 1,
    durationMs: 2_000,
    retryDelay: { durationMs: 1_000, source: 'backoff' },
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
  };
}

function createSuccessfulAttempt(attemptNumber: number): ProductCrawlAttempt {
  return {
    attemptNumber,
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
  };
}

describe('PersistedCrawlJobExecutor', () => {
  it('persists retrying attempts and atomically finalizes the stopping attempt', async () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);
    const runner = new ScriptedProductCrawlRunner([
      createRetryingAttempt(),
      createSuccessfulAttempt(2),
    ]);
    const executor = new PersistedCrawlJobExecutor(
      store,
      runner,
      new SequenceEpochClock([
        Date.parse('2026-07-13T12:01:02.000Z'),
        Date.parse('2026-07-13T12:01:05.500Z'),
      ]),
      new SequenceIdentifierGenerator([firstAttemptId, secondAttemptId]),
    );

    try {
      store.createRun(createRunInput());
      store.claimNextJob({
        runId,
        claimedAt: '2026-07-13T12:00:30.000Z',
      });

      const result = await executor.execute({ runId, jobId });

      expect(runner.initialAttemptNumber).toBe(1);
      expect(result.execution.attempts).toHaveLength(2);
      expect(store.listAttemptsByJobId(runId, jobId)).toHaveLength(2);
      expect(result.persistence.job).toMatchObject({
        status: 'success',
        attempts: 2,
      });
      expect(result.persistence.product.result.title).toBe('Example product');
      expect(result.persistence.run).toMatchObject({
        successes: 1,
        failures: 0,
        status: 'completed',
      });
    } finally {
      database.close();
    }
  });

  it('continues from the persisted attempt count', async () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);
    const runner = new ScriptedProductCrawlRunner([
      createSuccessfulAttempt(2),
    ]);
    const executor = new PersistedCrawlJobExecutor(
      store,
      runner,
      new SequenceEpochClock([
        Date.parse('2026-07-13T12:01:05.500Z'),
      ]),
      new SequenceIdentifierGenerator([secondAttemptId]),
    );

    try {
      store.createRun(createRunInput());
      store.claimNextJob({
        runId,
        claimedAt: '2026-07-13T12:00:30.000Z',
      });
      const retryingAttempt = createRetryingAttempt();
      store.recordAttempt({
        id: firstAttemptId,
        runId,
        jobId,
        startedAt: '2026-07-13T12:01:00.000Z',
        finishedAt: '2026-07-13T12:01:02.000Z',
        recordedAt: '2026-07-13T12:01:02.000Z',
        attempt: retryingAttempt,
      });

      await executor.execute({ runId, jobId });

      expect(runner.initialAttemptNumber).toBe(2);
      expect(store.listAttemptsByJobId(runId, jobId).map((attempt) =>
        attempt.attemptNumber,
      )).toEqual([1, 2]);
      expect(store.findJobById(runId, jobId)?.status).toBe('success');
    } finally {
      database.close();
    }
  });
});
