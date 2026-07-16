import type { CrawlRunRecord } from '../../domain/persistence/crawl-run-record.schema.js';
import type { CrawlRunOrchestrator } from './interfaces/crawl-run-orchestrator.interface.js';
import type { CrawlerStore } from './interfaces/crawler-store.interface.js';
import type { PersistedCrawlRunPreparer } from './interfaces/persisted-crawl-run-preparer.interface.js';
import type { RunExecutionLifecycle } from './interfaces/run-execution-lifecycle.interface.js';
import {
  executePersistedCrawlRunResultSchema,
  type ExecutePersistedCrawlRunResult,
} from './schemas/execute-persisted-crawl-run-result.schema.js';
import {
  executePersistedCrawlWorkflowInputSchema,
  type ExecutePersistedCrawlWorkflowInput,
} from './schemas/execute-persisted-crawl-workflow-input.schema.js';
import {
  executePersistedCrawlWorkflowResultSchema,
  type ExecutePersistedCrawlWorkflowResult,
} from './schemas/execute-persisted-crawl-workflow-result.schema.js';

export class PersistedCrawlWorkflow {
  constructor(
    private readonly preparer: PersistedCrawlRunPreparer,
    private readonly store: CrawlerStore,
    private readonly orchestrator: CrawlRunOrchestrator,
    private readonly lifecycle: RunExecutionLifecycle = {
      start: () => {},
      stop: () => {},
    },
  ) {}

  async execute(
    input: ExecutePersistedCrawlWorkflowInput,
  ): Promise<ExecutePersistedCrawlWorkflowResult> {
    const validatedInput = executePersistedCrawlWorkflowInputSchema.parse(input);

    if (validatedInput.mode === 'create') {
      const preparation = await this.preparer.execute({
        filePath: validatedInput.filePath,
      });
      const execution = await this.executeRun(
        preparation.persistence.run,
        validatedInput.concurrency,
      );

      return executePersistedCrawlWorkflowResultSchema.parse({
        mode: 'create',
        preparation,
        execution,
      });
    }

    const recovery = this.store.resumeRun({
      runId: validatedInput.runId,
      staleBefore: validatedInput.staleBefore,
      resumedAt: validatedInput.resumedAt,
    });
    const execution = await this.executeRun(
      recovery.run,
      validatedInput.concurrency,
    );

    return executePersistedCrawlWorkflowResultSchema.parse({
      mode: 'resume',
      recovery,
      execution,
    });
  }

  private executeRun(
    run: CrawlRunRecord,
    concurrency: number,
  ): Promise<ExecutePersistedCrawlRunResult> {
    if (run.status === 'completed') {
      return Promise.resolve(
        executePersistedCrawlRunResultSchema.parse({
          run,
          concurrency,
          claimedJobs: 0,
          completedJobs: 0,
          executions: [],
        }),
      );
    }

    this.lifecycle.start({ runId: run.id });
    return this.orchestrator
      .execute({ runId: run.id, concurrency })
      .finally(() => this.lifecycle.stop());
  }
}
