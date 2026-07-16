import { describe, expect, it } from 'vitest';

import type { CreateCrawlRunInput } from '../schemas/create-crawl-run-input.schema.js';
import type { EpochClock } from '../../interfaces/epoch-clock.interface.js';
import type { IdentifierGenerator } from '../../interfaces/identifier-generator.interface.js';
import type { ProductCrawlRunner } from '../../interfaces/product-crawl-runner.interface.js';
import type { ProductCrawlRunnerOptions } from '../../interfaces/product-crawl-runner-options.interface.js';
import type { PersistedCrawlObserver } from '../../observability/interfaces/persisted-crawl-observer.interface.js';
import type { PersistedCrawlEvent } from '../../observability/schemas/persisted-crawl-event.schema.js';
import { PersistedCrawlJobExecutor } from '../persisted-crawl-job-executor.js';
import { PersistedCrawlRunOrchestrator } from '../persisted-crawl-run-orchestrator.js';
import { CrawlRunStateConflictError } from '../errors/crawl-run-state-conflict.error.js';
import {
  productCrawlExecutionSchema,
  type ProductCrawlExecution,
} from '../../../domain/product-crawl-execution.schema.js';
import { SqliteCrawlerStoreAdapter } from '../../../infrastructure/persistence/sqlite/adapters/sqlite-crawler-store.adapter.js';
import { SqliteDatabaseAdapter } from '../../../infrastructure/persistence/sqlite/adapters/sqlite-database.adapter.js';
import { FileSystemMigrationSource } from '../../../infrastructure/persistence/sqlite/migrations/file-system-migration-source.js';
import { SqliteMigrationRunner } from '../../../infrastructure/persistence/sqlite/migrations/sqlite-migration-runner.js';

class IncrementingEpochClock implements EpochClock {
  private current: number;

  constructor(start: string, private readonly incrementMs: number) {
    this.current = Date.parse(start);
  }

  now(): number {
    const value = this.current;
    this.current += this.incrementMs;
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

class RecordingObserver implements PersistedCrawlObserver {
  readonly events: PersistedCrawlEvent[] = [];

  observe(event: PersistedCrawlEvent): void {
    this.events.push(event);
  }
}

class ConcurrentSuccessRunner implements ProductCrawlRunner {
  active = 0;
  maxActive = 0;

  async execute(
    url: string,
    options: ProductCrawlRunnerOptions = {},
  ): Promise<ProductCrawlExecution> {
    this.active += 1;
    this.maxActive = Math.max(this.maxActive, this.active);

    try {
      await new Promise((resolve) => setTimeout(resolve, 5));
      const attempt = {
        attemptNumber: options.initialAttemptNumber ?? 1,
        durationMs: 100,
        retryDelay: null,
        diagnostics: {
          requestedUrl: url,
          finalUrl: url,
          documentStatus: 200,
          itemResponseStatus: 200,
          itemResponseState: 'received' as const,
          retryAfter: null,
        },
        retryDecision: { retry: false as const, reason: 'SUCCESS' as const },
        outcome: {
          kind: 'success' as const,
          result: {
            title: `Product ${url.at(-1)}`,
            normal_price: 'R$ 10,00',
            discount_price: null,
            product_url: url,
            image_url: null,
            status: 'success' as const,
            error_message: null,
          },
        },
      };
      await options.attemptObserver?.observe(attempt);

      return productCrawlExecutionSchema.parse({
        totalDurationMs: attempt.durationMs,
        attempts: [attempt],
        outcome: attempt.outcome,
      });
    } finally {
      this.active -= 1;
    }
  }
}

class BlockingSuccessRunner implements ProductCrawlRunner {
  private releaseExecution: (() => void) | null = null;
  private markStarted: (() => void) | null = null;
  private readonly started = new Promise<void>((resolve) => {
    this.markStarted = resolve;
  });
  private readonly released = new Promise<void>((resolve) => {
    this.releaseExecution = resolve;
  });

  waitUntilStarted(): Promise<void> {
    return this.started;
  }

  release(): void {
    this.releaseExecution?.();
  }

  async execute(
    url: string,
    options: ProductCrawlRunnerOptions = {},
  ): Promise<ProductCrawlExecution> {
    this.markStarted?.();
    await this.released;
    const attempt = {
      attemptNumber: options.initialAttemptNumber ?? 1,
      durationMs: 100,
      retryDelay: null,
      diagnostics: {
        requestedUrl: url,
        finalUrl: url,
        documentStatus: 200,
        itemResponseStatus: 200,
        itemResponseState: 'received' as const,
        retryAfter: null,
      },
      retryDecision: { retry: false as const, reason: 'SUCCESS' as const },
      outcome: {
        kind: 'success' as const,
        result: {
          title: 'Product',
          normal_price: 'R$ 10,00',
          discount_price: null,
          product_url: url,
          image_url: null,
          status: 'success' as const,
          error_message: null,
        },
      },
    };
    await options.attemptObserver?.observe(attempt);
    return productCrawlExecutionSchema.parse({
      totalDurationMs: attempt.durationMs,
      attempts: [attempt],
      outcome: attempt.outcome,
    });
  }
}

class FixedMigrationClock implements EpochClock {
  now(): number {
    return Date.parse('2026-07-13T12:00:00.000Z');
  }
}

const runId = '11111111-1111-4111-8111-111111111111';
const jobIds = [
  '22222222-2222-4222-8222-222222222222',
  '33333333-3333-4333-8333-333333333333',
  '44444444-4444-4444-8444-444444444444',
] as const;
const invalidJobId = '55555555-5555-4555-8555-555555555555';
const urls = [
  'https://example.com/product?item=1',
  'https://example.com/product?item=2',
  'https://example.com/product?item=3',
] as const;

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
    totalUrls: 5,
    jobs: [
      ...jobIds.map((id, index) => ({
        id,
        rowNumber: index === 0 ? 2 : index + 3,
        rawUrl: urls[index]!,
        normalizedUrl: urls[index]!,
        urlHash: String.fromCharCode(97 + index).repeat(64),
        status: 'pending' as const,
        lastErrorCode: null,
        lastErrorMessage: null,
      })),
      {
        id: invalidJobId,
        rowNumber: 6,
        rawUrl: 'invalid-url',
        normalizedUrl: null,
        urlHash: 'd'.repeat(64),
        status: 'failed_permanent',
        lastErrorCode: 'INVALID_URL',
        lastErrorMessage: 'URL is invalid',
      },
    ],
    inputRows: [
      {
        rowNumber: 2,
        rawUrl: urls[0],
        normalizedUrl: urls[0],
        jobId: jobIds[0],
        duplicateOfRowNumber: null,
      },
      {
        rowNumber: 3,
        rawUrl: urls[0],
        normalizedUrl: urls[0],
        jobId: jobIds[0],
        duplicateOfRowNumber: 2,
      },
      {
        rowNumber: 4,
        rawUrl: urls[1],
        normalizedUrl: urls[1],
        jobId: jobIds[1],
        duplicateOfRowNumber: null,
      },
      {
        rowNumber: 5,
        rawUrl: urls[2],
        normalizedUrl: urls[2],
        jobId: jobIds[2],
        duplicateOfRowNumber: null,
      },
      {
        rowNumber: 6,
        rawUrl: 'invalid-url',
        normalizedUrl: null,
        jobId: invalidJobId,
        duplicateOfRowNumber: null,
      },
    ],
  };
}

describe('PersistedCrawlRunOrchestrator', () => {
  it('claims and completes all pending jobs with bounded concurrency', async () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);
    const runner = new ConcurrentSuccessRunner();
    const observer = new RecordingObserver();
    const jobExecutor = new PersistedCrawlJobExecutor(
      store,
      runner,
      new IncrementingEpochClock('2026-07-13T12:01:00.000Z', 1_000),
      new SequenceIdentifierGenerator([
        '66666666-6666-4666-8666-666666666666',
        '77777777-7777-4777-8777-777777777777',
        '88888888-8888-4888-8888-888888888888',
      ]),
      observer,
    );
    const orchestrator = new PersistedCrawlRunOrchestrator(
      store,
      jobExecutor,
      new IncrementingEpochClock('2026-07-13T12:00:10.000Z', 100),
      observer,
    );

    try {
      store.createRun(createRunInput());

      const result = await orchestrator.execute({ runId, concurrency: 2 });

      expect(runner.maxActive).toBe(2);
      expect(result).toMatchObject({
        concurrency: 2,
        claimedJobs: 3,
        completedJobs: 3,
        run: {
          successes: 4,
          failures: 1,
          status: 'completed',
        },
      });
      expect(
        result.executions.map((execution) => execution.persistence.job.rowNumber),
      ).toEqual([2, 4, 5]);
      expect(
        store.listJobsByRunId(runId).filter((job) =>
          ['pending', 'processing'].includes(job.status),
        ),
      ).toEqual([]);
      expect(observer.events.map((event) => event.event)).toEqual([
        'run_started',
        'job_started',
        'job_started',
        'attempt_finished',
        'job_finished',
        'run_progress',
        'job_started',
        'attempt_finished',
        'job_finished',
        'run_progress',
        'attempt_finished',
        'job_finished',
        'run_progress',
        'run_finished',
      ]);
    } finally {
      database.close();
    }
  });

  it('does not execute an already completed run again', async () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);
    const runner = new ConcurrentSuccessRunner();
    const orchestrator = new PersistedCrawlRunOrchestrator(
      store,
      new PersistedCrawlJobExecutor(
        store,
        runner,
        new IncrementingEpochClock('2026-07-13T12:01:00.000Z', 1_000),
        new SequenceIdentifierGenerator([
          '66666666-6666-4666-8666-666666666666',
          '77777777-7777-4777-8777-777777777777',
          '88888888-8888-4888-8888-888888888888',
        ]),
      ),
      new IncrementingEpochClock('2026-07-13T12:00:10.000Z', 100),
    );

    try {
      store.createRun(createRunInput());
      await orchestrator.execute({ runId, concurrency: 2 });

      await expect(
        orchestrator.execute({ runId, concurrency: 2 }),
      ).rejects.toThrow(CrawlRunStateConflictError);
      expect(runner.maxActive).toBe(2);
    } finally {
      database.close();
    }
  });

  it('resumes only unfinished work after interruption', async () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);
    const runner = new BlockingSuccessRunner();
    const orchestrator = new PersistedCrawlRunOrchestrator(
      store,
      new PersistedCrawlJobExecutor(
        store,
        runner,
        new IncrementingEpochClock('2026-07-13T12:01:00.000Z', 1_000),
        new SequenceIdentifierGenerator([
          '66666666-6666-4666-8666-666666666666',
        ]),
      ),
      new IncrementingEpochClock('2026-07-13T12:00:10.000Z', 100),
    );

    try {
      store.createRun(createRunInput());
      const execution = orchestrator.execute({ runId, concurrency: 1 });
      await runner.waitUntilStarted();

      store.interruptRun({
        runId,
        interruptedAt: '2026-07-13T12:00:30.000Z',
      });
      runner.release();
      const result = await execution;

      expect(result).toMatchObject({
        claimedJobs: 1,
        completedJobs: 1,
        run: {
          status: 'interrupted',
          finishedAt: '2026-07-13T12:00:30.000Z',
          successes: 2,
          failures: 1,
        },
      });
      expect(store.listJobsByRunId(runId).map((job) => job.status)).toEqual([
        'success',
        'pending',
        'pending',
        'failed_permanent',
      ]);
      expect(
        store.claimNextJob({
          runId,
          claimedAt: '2026-07-13T12:02:00.000Z',
        }),
      ).toBeNull();

      const recovery = store.resumeRun({
        runId,
        staleBefore: '2026-07-13T12:02:00.000Z',
        resumedAt: '2026-07-13T12:03:00.000Z',
      });
      expect(recovery).toMatchObject({
        run: { status: 'running', finishedAt: null },
        pendingJobCount: 2,
      });

      const resumedRunner = new ConcurrentSuccessRunner();
      const resumedOrchestrator = new PersistedCrawlRunOrchestrator(
        store,
        new PersistedCrawlJobExecutor(
          store,
          resumedRunner,
          new IncrementingEpochClock('2026-07-13T12:04:00.000Z', 1_000),
          new SequenceIdentifierGenerator([
            '77777777-7777-4777-8777-777777777777',
            '88888888-8888-4888-8888-888888888888',
          ]),
        ),
        new IncrementingEpochClock('2026-07-13T12:03:10.000Z', 100),
      );
      const resumedExecution = await resumedOrchestrator.execute({
        runId,
        concurrency: 2,
      });

      expect(resumedExecution).toMatchObject({
        claimedJobs: 2,
        completedJobs: 2,
        run: {
          status: 'completed',
          successes: 4,
          failures: 1,
        },
      });
      expect(
        resumedExecution.executions.map(
          (execution) => execution.persistence.job.rowNumber,
        ),
      ).toEqual([4, 5]);
      expect(store.listAttemptsByJobId(runId, jobIds[0])).toHaveLength(1);
      expect(store.findProductByJobId(runId, jobIds[0])).toMatchObject({
        result: {
          title: 'Product',
          status: 'success',
        },
      });
      expect(store.listJobsByRunId(runId).map((job) => job.status)).toEqual([
        'success',
        'success',
        'success',
        'failed_permanent',
      ]);
    } finally {
      database.close();
    }
  });
});
