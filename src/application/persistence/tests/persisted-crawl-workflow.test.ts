import { describe, expect, it } from 'vitest';

import type { EpochClock } from '../../interfaces/epoch-clock.interface.js';
import type { CrawlRunOrchestrator } from '../interfaces/crawl-run-orchestrator.interface.js';
import type { PersistedCrawlRunPreparer } from '../interfaces/persisted-crawl-run-preparer.interface.js';
import type { RunExecutionLifecycle } from '../interfaces/run-execution-lifecycle.interface.js';
import { PersistedCrawlWorkflow } from '../persisted-crawl-workflow.js';
import type { ExecutePersistedCrawlRunInput } from '../schemas/execute-persisted-crawl-run-input.schema.js';
import type { ExecutePersistedCrawlRunResult } from '../schemas/execute-persisted-crawl-run-result.schema.js';
import type { PreparePersistedCrawlRunResult } from '../schemas/prepare-persisted-crawl-run-result.schema.js';
import { SqliteCrawlerStoreAdapter } from '../../../infrastructure/persistence/sqlite/adapters/sqlite-crawler-store.adapter.js';
import { SqliteDatabaseAdapter } from '../../../infrastructure/persistence/sqlite/adapters/sqlite-database.adapter.js';
import { FileSystemMigrationSource } from '../../../infrastructure/persistence/sqlite/migrations/file-system-migration-source.js';
import { SqliteMigrationRunner } from '../../../infrastructure/persistence/sqlite/migrations/sqlite-migration-runner.js';

class FixedEpochClock implements EpochClock {
  now(): number {
    return Date.parse('2026-07-13T12:00:00.000Z');
  }
}

class StubPreparer implements PersistedCrawlRunPreparer {
  readonly filePaths: string[] = [];

  constructor(private readonly result: PreparePersistedCrawlRunResult) {}

  async execute(input: { filePath: string }): Promise<PreparePersistedCrawlRunResult> {
    this.filePaths.push(input.filePath);
    return this.result;
  }
}

class RecordingOrchestrator implements CrawlRunOrchestrator {
  readonly inputs: ExecutePersistedCrawlRunInput[] = [];

  constructor(
    private readonly store: SqliteCrawlerStoreAdapter,
    private readonly finalRun: ExecutePersistedCrawlRunResult['run'] | null = null,
  ) {}

  async execute(
    input: ExecutePersistedCrawlRunInput,
  ): Promise<ExecutePersistedCrawlRunResult> {
    this.inputs.push(input);
    const run = this.finalRun ?? this.store.findRunById(input.runId);
    if (run === null) {
      throw new Error('Run was not found');
    }
    return {
      run,
      concurrency: input.concurrency,
      claimedJobs: 0,
      completedJobs: 0,
      executions: [],
    };
  }
}

class RejectingOrchestrator implements CrawlRunOrchestrator {
  execute(): Promise<ExecutePersistedCrawlRunResult> {
    return Promise.reject(new Error('Orchestration failed'));
  }
}

class RecordingLifecycle implements RunExecutionLifecycle {
  readonly startedRunIds: string[] = [];
  stopCount = 0;

  start(input: { runId: string }): void {
    this.startedRunIds.push(input.runId);
  }

  stop(): void {
    this.stopCount += 1;
  }
}

const runId = '11111111-1111-4111-8111-111111111111';
const jobId = '22222222-2222-4222-8222-222222222222';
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

function createPreparation(
  status: 'running' | 'completed',
): PreparePersistedCrawlRunResult {
  const invalid = status === 'completed';
  return {
    input: {
      sourceFile: 'products.xlsx',
      sheetName: 'Products',
      columnName: 'url',
      totalDataRows: 1,
      emptyRows: 0,
      validRows: invalid ? 0 : 1,
      invalidRows: invalid ? 1 : 0,
      duplicateRows: 0,
      uniqueUrls: invalid ? 0 : 1,
      records: [
        invalid
          ? {
              rowNumber: 2,
              rawValue: 'invalid-url',
              normalizedUrl: null,
              status: 'invalid',
              duplicateOfRowNumber: null,
              errorMessage: 'URL is invalid',
            }
          : {
              rowNumber: 2,
              rawValue: productUrl,
              normalizedUrl: productUrl,
              status: 'valid',
              duplicateOfRowNumber: null,
              errorMessage: null,
            },
      ],
    },
    persistence: {
      run: {
        id: runId,
        startedAt: '2026-07-13T12:00:00.000Z',
        finishedAt: invalid ? '2026-07-13T12:00:00.000Z' : null,
        inputFile: 'products.xlsx',
        totalUrls: 1,
        successes: 0,
        failures: invalid ? 1 : 0,
        status,
      },
      jobs: [
        {
          id: jobId,
          runId,
          rowNumber: 2,
          rawUrl: invalid ? 'invalid-url' : productUrl,
          normalizedUrl: invalid ? null : productUrl,
          urlHash: 'a'.repeat(64),
          status: invalid ? 'failed_permanent' : 'pending',
          attempts: 0,
          lastErrorCode: invalid ? 'INVALID_URL' : null,
          lastErrorMessage: invalid ? 'URL is invalid' : null,
          createdAt: '2026-07-13T12:00:00.000Z',
          updatedAt: '2026-07-13T12:00:00.000Z',
        },
      ],
      inputRows: [
        {
          runId,
          rowNumber: 2,
          rawUrl: invalid ? 'invalid-url' : productUrl,
          normalizedUrl: invalid ? null : productUrl,
          jobId,
          duplicateOfRowNumber: null,
          createdAt: '2026-07-13T12:00:00.000Z',
        },
      ],
    },
  };
}

describe('PersistedCrawlWorkflow', () => {
  it('prepares a new run and passes it to orchestration', async () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);
    const preparer = new StubPreparer(createPreparation('running'));
    const completedRun = {
      ...createPreparation('running').persistence.run,
      finishedAt: '2026-07-13T12:10:00.000Z',
      successes: 1,
      status: 'completed' as const,
    };
    const orchestrator = new RecordingOrchestrator(store, completedRun);
    const workflow = new PersistedCrawlWorkflow(preparer, store, orchestrator);

    try {
      const result = await workflow.execute({
        mode: 'create',
        filePath: '/tmp/products.xlsx',
        concurrency: 2,
      });

      expect(result.mode).toBe('create');
      expect(preparer.filePaths).toEqual(['/tmp/products.xlsx']);
      expect(orchestrator.inputs).toEqual([{ runId, concurrency: 2 }]);
      expect(result.execution.run.status).toBe('completed');
    } finally {
      database.close();
    }
  });

  it('skips orchestration when preparation already completed the run', async () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);
    const preparer = new StubPreparer(createPreparation('completed'));
    const orchestrator = new RecordingOrchestrator(store);
    const workflow = new PersistedCrawlWorkflow(preparer, store, orchestrator);

    try {
      const result = await workflow.execute({
        mode: 'create',
        filePath: '/tmp/products.xlsx',
        concurrency: 2,
      });

      expect(result.execution).toMatchObject({
        claimedJobs: 0,
        completedJobs: 0,
        run: { status: 'completed', failures: 1 },
      });
      expect(orchestrator.inputs).toEqual([]);
    } finally {
      database.close();
    }
  });

  it('recovers stale work before invoking resume orchestration', async () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);
    store.createRun({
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
    });
    store.claimNextJob({
      runId,
      claimedAt: '2026-07-13T12:01:00.000Z',
    });
    const preparer = new StubPreparer(createPreparation('running'));
    const orchestrator = new RecordingOrchestrator(store);
    const workflow = new PersistedCrawlWorkflow(preparer, store, orchestrator);

    try {
      const result = await workflow.execute({
        mode: 'resume',
        runId,
        staleBefore: '2026-07-13T12:05:00.000Z',
        resumedAt: '2026-07-13T12:10:00.000Z',
        concurrency: 3,
      });

      expect(result.mode).toBe('resume');
      if (result.mode === 'resume') {
        expect(result.recovery.recoveredJobs).toMatchObject([
          { id: jobId, status: 'pending' },
        ]);
      }
      expect(orchestrator.inputs).toEqual([{ runId, concurrency: 3 }]);
    } finally {
      database.close();
    }
  });

  it('stops the run lifecycle when orchestration fails', async () => {
    const database = createDatabase();
    const store = new SqliteCrawlerStoreAdapter(database);
    const preparer = new StubPreparer(createPreparation('running'));
    const lifecycle = new RecordingLifecycle();
    const workflow = new PersistedCrawlWorkflow(
      preparer,
      store,
      new RejectingOrchestrator(),
      lifecycle,
    );

    try {
      await expect(
        workflow.execute({
          mode: 'create',
          filePath: '/tmp/products.xlsx',
          concurrency: 2,
        }),
      ).rejects.toThrow('Orchestration failed');
      expect(lifecycle.startedRunIds).toEqual([runId]);
      expect(lifecycle.stopCount).toBe(1);
    } finally {
      database.close();
    }
  });
});
