import type { ProductCrawlAttempt } from '../../domain/product-crawl-attempt.schema.js';
import type { FinalizeCrawlJobResult } from './schemas/finalize-crawl-job-result.schema.js';
import type { EpochClock } from '../interfaces/epoch-clock.interface.js';
import type { IdentifierGenerator } from '../interfaces/identifier-generator.interface.js';
import type { ProductCrawlAttemptObserver } from '../interfaces/product-crawl-attempt-observer.interface.js';
import type { ProductCrawlRunner } from '../interfaces/product-crawl-runner.interface.js';
import type { PersistedCrawlObserver } from '../observability/interfaces/persisted-crawl-observer.interface.js';
import { NoopPersistedCrawlObserver } from '../observability/noop-persisted-crawl-observer.js';
import { persistedCrawlEventSchema } from '../observability/schemas/persisted-crawl-event.schema.js';
import { CrawlJobNotFoundError } from './errors/crawl-job-not-found.error.js';
import { CrawlJobStateConflictError } from './errors/crawl-job-state-conflict.error.js';
import { CrawlJobExecutionError } from './errors/crawl-job-execution.error.js';
import type { CrawlerStore } from './interfaces/crawler-store.interface.js';
import type { CrawlJobExecutor } from './interfaces/crawl-job-executor.interface.js';
import {
  executePersistedCrawlJobInputSchema,
  type ExecutePersistedCrawlJobInput,
} from './schemas/execute-persisted-crawl-job-input.schema.js';
import {
  executePersistedCrawlJobResultSchema,
  type ExecutePersistedCrawlJobResult,
} from './schemas/execute-persisted-crawl-job-result.schema.js';

class StoreCrawlAttemptObserver implements ProductCrawlAttemptObserver {
  private finalization: FinalizeCrawlJobResult | null = null;

  constructor(
    private readonly runId: string,
    private readonly jobId: string,
    private readonly store: CrawlerStore,
    private readonly clock: EpochClock,
    private readonly identifierGenerator: IdentifierGenerator,
    private readonly observer: PersistedCrawlObserver,
  ) {}

  observe(attempt: ProductCrawlAttempt): void {
    const finishedAtMs = this.clock.now();
    const finishedAt = new Date(finishedAtMs).toISOString();
    const input = {
      id: this.identifierGenerator.generate(),
      runId: this.runId,
      jobId: this.jobId,
      startedAt: new Date(finishedAtMs - attempt.durationMs).toISOString(),
      finishedAt,
      recordedAt: finishedAt,
      attempt,
    };

    if (attempt.retryDecision.retry) {
      this.store.recordAttempt(input);
    } else {
      this.finalization = this.store.recordFinalAttempt(input);
    }

    this.observer.observe(
      persistedCrawlEventSchema.parse({
        event: 'attempt_finished',
        run_id: this.runId,
        job_id: this.jobId,
        occurred_at: finishedAt,
        attempt: attempt.attemptNumber,
        outcome: attempt.outcome.kind,
        error_code:
          attempt.outcome.kind === 'failure' ? attempt.outcome.error.code : null,
        document_status: attempt.diagnostics.documentStatus,
        item_response_status: attempt.diagnostics.itemResponseStatus,
        duration_ms: attempt.durationMs,
        retry: attempt.retryDecision.retry,
        retry_delay_ms: attempt.retryDelay?.durationMs ?? null,
      }),
    );
  }

  getFinalization(): FinalizeCrawlJobResult | null {
    return this.finalization;
  }
}

export class PersistedCrawlJobExecutor implements CrawlJobExecutor {
  constructor(
    private readonly store: CrawlerStore,
    private readonly runner: ProductCrawlRunner,
    private readonly clock: EpochClock,
    private readonly identifierGenerator: IdentifierGenerator,
    private readonly observer: PersistedCrawlObserver = new NoopPersistedCrawlObserver(),
  ) {}

  async execute(
    input: ExecutePersistedCrawlJobInput,
  ): Promise<ExecutePersistedCrawlJobResult> {
    const validatedInput = executePersistedCrawlJobInputSchema.parse(input);
    const job = this.store.findJobById(
      validatedInput.runId,
      validatedInput.jobId,
    );
    if (job === null) {
      throw new CrawlJobNotFoundError(
        validatedInput.runId,
        validatedInput.jobId,
      );
    }
    if (job.status !== 'processing') {
      throw new CrawlJobStateConflictError(
        job.id,
        'processing',
        job.status,
      );
    }
    if (job.normalizedUrl === null) {
      throw new CrawlJobExecutionError(job.id, 'normalized URL is missing');
    }

    const observer = new StoreCrawlAttemptObserver(
      job.runId,
      job.id,
      this.store,
      this.clock,
      this.identifierGenerator,
      this.observer,
    );
    const execution = await this.runner.execute(job.normalizedUrl, {
      initialAttemptNumber: job.attempts + 1,
      attemptObserver: observer,
    });
    const persistence = observer.getFinalization();
    if (persistence === null) {
      throw new CrawlJobExecutionError(
        job.id,
        'runner finished without a final persisted attempt',
      );
    }

    return executePersistedCrawlJobResultSchema.parse({
      execution,
      persistence,
    });
  }
}
