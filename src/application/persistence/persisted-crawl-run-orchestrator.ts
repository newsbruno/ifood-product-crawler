import type { EpochClock } from '../interfaces/epoch-clock.interface.js';
import type { PersistedCrawlObserver } from '../observability/interfaces/persisted-crawl-observer.interface.js';
import { NoopPersistedCrawlObserver } from '../observability/noop-persisted-crawl-observer.js';
import { persistedCrawlEventSchema } from '../observability/schemas/persisted-crawl-event.schema.js';
import { CrawlRunNotFoundError } from './errors/crawl-run-not-found.error.js';
import { CrawlRunStateConflictError } from './errors/crawl-run-state-conflict.error.js';
import type { CrawlJobExecutor } from './interfaces/crawl-job-executor.interface.js';
import type { CrawlRunOrchestrator } from './interfaces/crawl-run-orchestrator.interface.js';
import type { CrawlerStore } from './interfaces/crawler-store.interface.js';
import {
  executePersistedCrawlRunInputSchema,
  type ExecutePersistedCrawlRunInput,
} from './schemas/execute-persisted-crawl-run-input.schema.js';
import {
  executePersistedCrawlRunResultSchema,
  type ExecutePersistedCrawlRunResult,
} from './schemas/execute-persisted-crawl-run-result.schema.js';
import type { ExecutePersistedCrawlJobResult } from './schemas/execute-persisted-crawl-job-result.schema.js';

export class PersistedCrawlRunOrchestrator implements CrawlRunOrchestrator {
  constructor(
    private readonly store: CrawlerStore,
    private readonly jobExecutor: CrawlJobExecutor,
    private readonly clock: EpochClock,
    private readonly observer: PersistedCrawlObserver = new NoopPersistedCrawlObserver(),
  ) {}

  async execute(
    input: ExecutePersistedCrawlRunInput,
  ): Promise<ExecutePersistedCrawlRunResult> {
    const validatedInput = executePersistedCrawlRunInputSchema.parse(input);
    const initialRun = this.store.findRunById(validatedInput.runId);
    if (initialRun === null) {
      throw new CrawlRunNotFoundError(validatedInput.runId);
    }
    if (initialRun.status !== 'running') {
      throw new CrawlRunStateConflictError(initialRun.id, initialRun.status);
    }
    const startedAtMs = this.clock.now();
    this.observer.observe(
      persistedCrawlEventSchema.parse({
        event: 'run_started',
        run_id: initialRun.id,
        occurred_at: new Date(startedAtMs).toISOString(),
        total_input: initialRun.totalUrls,
        total_unique: this.store.listJobsByRunId(initialRun.id).length,
        concurrency: validatedInput.concurrency,
      }),
    );

    const executions: ExecutePersistedCrawlJobResult[] = [];
    let claimedJobs = 0;
    const workers = Array.from(
      { length: validatedInput.concurrency },
      (_, workerIndex) => this.runWorker(validatedInput.runId, workerIndex + 1, executions, () => {
        claimedJobs += 1;
      }),
    );
    await Promise.all(workers);

    const run = this.store.findRunById(validatedInput.runId);
    if (run === null) {
      throw new CrawlRunNotFoundError(validatedInput.runId);
    }
    const finishedAtMs = this.clock.now();
    const processed = run.successes + run.failures;
    this.observer.observe(
      persistedCrawlEventSchema.parse({
        event: 'run_finished',
        run_id: run.id,
        occurred_at: new Date(finishedAtMs).toISOString(),
        status: run.status,
        total_input: run.totalUrls,
        processed,
        successes: run.successes,
        failures: run.failures,
        success_rate: processed === 0 ? 0 : (run.successes / processed) * 100,
        elapsed_ms: Math.max(0, finishedAtMs - startedAtMs),
      }),
    );
    const orderedExecutions = executions.sort(
      (left, right) =>
        left.persistence.job.rowNumber - right.persistence.job.rowNumber,
    );

    return executePersistedCrawlRunResultSchema.parse({
      run,
      concurrency: validatedInput.concurrency,
      claimedJobs,
      completedJobs: orderedExecutions.length,
      executions: orderedExecutions,
    });
  }

  private async runWorker(
    runId: string,
    worker: number,
    executions: ExecutePersistedCrawlJobResult[],
    onClaim: () => void,
  ): Promise<void> {
    while (true) {
      const job = this.store.claimNextJob({
        runId,
        claimedAt: new Date(this.clock.now()).toISOString(),
      });
      if (job === null) {
        return;
      }

      onClaim();
      this.observer.observe(
        persistedCrawlEventSchema.parse({
          event: 'job_started',
          run_id: runId,
          job_id: job.id,
          occurred_at: new Date(this.clock.now()).toISOString(),
          row_number: job.rowNumber,
          url: job.normalizedUrl,
          attempt: job.attempts + 1,
          worker,
        }),
      );
      const execution = await this.jobExecutor.execute({ runId, jobId: job.id });
      executions.push(execution);
      const { run, job: completedJob } = execution.persistence;
      const processed = run.successes + run.failures;
      const occurredAt = new Date(this.clock.now()).toISOString();
      this.observer.observe(
        persistedCrawlEventSchema.parse({
          event: 'job_finished',
          run_id: runId,
          job_id: completedJob.id,
          occurred_at: occurredAt,
          row_number: completedJob.rowNumber,
          status: completedJob.status,
          attempts: completedJob.attempts,
          duration_ms: execution.execution.totalDurationMs,
          error_code: completedJob.lastErrorCode,
        }),
      );
      this.observer.observe(
        persistedCrawlEventSchema.parse({
          event: 'run_progress',
          run_id: runId,
          occurred_at: occurredAt,
          total_input: run.totalUrls,
          processed,
          successes: run.successes,
          failures: run.failures,
          remaining: Math.max(0, run.totalUrls - processed),
          success_rate: processed === 0 ? 0 : (run.successes / processed) * 100,
        }),
      );
    }
  }
}
