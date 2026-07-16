import { z } from 'zod';

import type { CrawlerStore } from '../../../../application/persistence/interfaces/crawler-store.interface.js';
import { CrawlJobNotFoundError } from '../../../../application/persistence/errors/crawl-job-not-found.error.js';
import { CrawlJobStateConflictError } from '../../../../application/persistence/errors/crawl-job-state-conflict.error.js';
import { CrawlAttemptSequenceError } from '../../../../application/persistence/errors/crawl-attempt-sequence.error.js';
import { CrawlAttemptNotFoundError } from '../../../../application/persistence/errors/crawl-attempt-not-found.error.js';
import { CrawlJobFinalizationError } from '../../../../application/persistence/errors/crawl-job-finalization.error.js';
import { CrawlRunNotFoundError } from '../../../../application/persistence/errors/crawl-run-not-found.error.js';
import { CrawlRunStateConflictError } from '../../../../application/persistence/errors/crawl-run-state-conflict.error.js';
import { CrawlRunInterruptionError } from '../../../../application/persistence/errors/crawl-run-interruption.error.js';
import {
  claimNextCrawlJobInputSchema,
  type ClaimNextCrawlJobInput,
} from '../../../../application/persistence/schemas/claim-next-crawl-job-input.schema.js';
import {
  createCrawlRunInputSchema,
  type CreateCrawlRunInput,
} from '../../../../application/persistence/schemas/create-crawl-run-input.schema.js';
import {
  createCrawlRunResultSchema,
  type CreateCrawlRunResult,
} from '../../../../application/persistence/schemas/create-crawl-run-result.schema.js';
import {
  releaseCrawlJobInputSchema,
  type ReleaseCrawlJobInput,
} from '../../../../application/persistence/schemas/release-crawl-job-input.schema.js';
import {
  recordCrawlAttemptInputSchema,
  type RecordCrawlAttemptInput,
} from '../../../../application/persistence/schemas/record-crawl-attempt-input.schema.js';
import {
  finalizeCrawlJobInputSchema,
  type FinalizeCrawlJobInput,
} from '../../../../application/persistence/schemas/finalize-crawl-job-input.schema.js';
import {
  finalizeCrawlJobResultSchema,
  type FinalizeCrawlJobResult,
} from '../../../../application/persistence/schemas/finalize-crawl-job-result.schema.js';
import {
  resumeCrawlRunInputSchema,
  type ResumeCrawlRunInput,
} from '../../../../application/persistence/schemas/resume-crawl-run-input.schema.js';
import {
  resumeCrawlRunResultSchema,
  type ResumeCrawlRunResult,
} from '../../../../application/persistence/schemas/resume-crawl-run-result.schema.js';
import {
  recordFinalCrawlAttemptInputSchema,
  type RecordFinalCrawlAttemptInput,
} from '../../../../application/persistence/schemas/record-final-crawl-attempt-input.schema.js';
import {
  interruptCrawlRunInputSchema,
  type InterruptCrawlRunInput,
} from '../../../../application/persistence/schemas/interrupt-crawl-run-input.schema.js';
import type { CrawlAttemptRecord } from '../../../../domain/persistence/crawl-attempt-record.schema.js';
import type { CrawlJobRecord } from '../../../../domain/persistence/crawl-job-record.schema.js';
import type { CrawlProductRecord } from '../../../../domain/persistence/crawl-product-record.schema.js';
import type { CrawlRunRecord } from '../../../../domain/persistence/crawl-run-record.schema.js';
import type { InputRowRecord } from '../../../../domain/persistence/input-row-record.schema.js';
import type { SqliteDatabase } from '../interfaces/sqlite-database.interface.js';
import { CrawlAttemptMapper } from '../mappers/crawl-attempt.mapper.js';
import { CrawlJobMapper } from '../mappers/crawl-job.mapper.js';
import { CrawlProductMapper } from '../mappers/crawl-product.mapper.js';
import { CrawlRunMapper } from '../mappers/crawl-run.mapper.js';
import { InputRowMapper } from '../mappers/input-row.mapper.js';
import { runProgressRowSchema } from '../schemas/run-progress-row.schema.js';

export class SqliteCrawlerStoreAdapter implements CrawlerStore {
  constructor(
    private readonly database: SqliteDatabase,
    private readonly runMapper = new CrawlRunMapper(),
    private readonly jobMapper = new CrawlJobMapper(),
    private readonly inputRowMapper = new InputRowMapper(),
    private readonly attemptMapper = new CrawlAttemptMapper(),
    private readonly productMapper = new CrawlProductMapper(),
  ) {}

  createRun(input: CreateCrawlRunInput): CreateCrawlRunResult {
    const validatedInput = createCrawlRunInputSchema.parse(input);

    this.database.transaction(() => {
      this.insertRun(validatedInput);
      validatedInput.jobs.forEach((job) => this.insertJob(validatedInput, job));
      validatedInput.inputRows.forEach((row) =>
        this.insertInputRow(validatedInput, row),
      );
      this.refreshRunProgress(validatedInput.id, validatedInput.startedAt);
    });

    const run = this.findRunById(validatedInput.id);
    if (run === null) {
      throw new Error('Created crawl run was not found');
    }

    return createCrawlRunResultSchema.parse({
      run,
      jobs: this.listJobsByRunId(validatedInput.id),
      inputRows: this.listInputRowsByRunId(validatedInput.id),
    });
  }

  claimNextJob(input: ClaimNextCrawlJobInput): CrawlJobRecord | null {
    const validatedInput = claimNextCrawlJobInputSchema.parse(input);
    const row = this.database.get(
      `UPDATE jobs
       SET status = 'processing', updated_at = ?
       WHERE id = (
         SELECT id
         FROM jobs
         WHERE run_id = ? AND status = 'pending'
           AND EXISTS (
             SELECT 1 FROM runs
             WHERE runs.id = jobs.run_id AND runs.status = 'running'
           )
         ORDER BY normalized_url, row_number, id
         LIMIT 1
       )
       AND status = 'pending'
       RETURNING id, run_id, row_number, raw_url, normalized_url, url_hash,
                 status, attempts, last_error_code, last_error_message,
                 created_at, updated_at`,
      [validatedInput.claimedAt, validatedInput.runId],
    );

    return row === undefined ? null : this.jobMapper.toDomain(row);
  }

  releaseJob(input: ReleaseCrawlJobInput): CrawlJobRecord {
    const validatedInput = releaseCrawlJobInputSchema.parse(input);
    const row = this.database.get(
      `UPDATE jobs
       SET status = 'pending', last_error_code = NULL,
           last_error_message = NULL, updated_at = ?
       WHERE id = ? AND run_id = ? AND status = 'processing'
       RETURNING id, run_id, row_number, raw_url, normalized_url, url_hash,
                 status, attempts, last_error_code, last_error_message,
                 created_at, updated_at`,
      [
        validatedInput.releasedAt,
        validatedInput.jobId,
        validatedInput.runId,
      ],
    );

    if (row !== undefined) {
      return this.jobMapper.toDomain(row);
    }

    const job = this.findJobById(validatedInput.runId, validatedInput.jobId);
    if (job === null) {
      throw new CrawlJobNotFoundError(
        validatedInput.runId,
        validatedInput.jobId,
      );
    }

    throw new CrawlJobStateConflictError(job.id, 'processing', job.status);
  }

  recordAttempt(input: RecordCrawlAttemptInput): CrawlAttemptRecord {
    const validatedInput = recordCrawlAttemptInputSchema.parse(input);

    return this.database.transaction(() => {
      const job = this.findJobById(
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

      const expectedAttemptNumber = job.attempts + 1;
      if (validatedInput.attempt.attemptNumber !== expectedAttemptNumber) {
        throw new CrawlAttemptSequenceError(
          job.id,
          expectedAttemptNumber,
          validatedInput.attempt.attemptNumber,
        );
      }

      this.insertAttempt(validatedInput);
      this.updateJobAfterAttempt(validatedInput);

      const attempt = this.findAttemptById(validatedInput.id);
      if (attempt === null) {
        throw new Error('Created crawl attempt was not found');
      }
      return attempt;
    });
  }

  recordFinalAttempt(
    input: RecordFinalCrawlAttemptInput,
  ): FinalizeCrawlJobResult {
    const validatedInput = recordFinalCrawlAttemptInputSchema.parse(input);

    return this.database.transaction(() => {
      this.requireRecordableJob(validatedInput);
      this.insertAttempt(validatedInput);
      this.updateJobAfterAttempt(validatedInput);

      const recordedJob = this.findJobById(
        validatedInput.runId,
        validatedInput.jobId,
      );
      const attempt = this.findAttemptById(validatedInput.id);
      if (recordedJob === null || attempt === null) {
        throw new Error('Recorded final attempt was not found');
      }

      const finalizationInput = finalizeCrawlJobInputSchema.parse({
        runId: validatedInput.runId,
        jobId: validatedInput.jobId,
        attemptId: validatedInput.id,
        finalizedAt: validatedInput.finishedAt,
        outcome: validatedInput.attempt.outcome,
      });
      this.assertFinalAttempt(recordedJob, attempt, finalizationInput);
      this.insertProduct(finalizationInput);
      this.updateFinalizedJob(finalizationInput);
      this.refreshRunProgress(
        finalizationInput.runId,
        finalizationInput.finalizedAt,
      );

      return this.readFinalizationResult(
        finalizationInput.runId,
        finalizationInput.jobId,
      );
    });
  }

  finalizeJob(input: FinalizeCrawlJobInput): FinalizeCrawlJobResult {
    const validatedInput = finalizeCrawlJobInputSchema.parse(input);

    return this.database.transaction(() => {
      const job = this.findJobById(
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

      const attempt = this.findAttemptById(validatedInput.attemptId);
      if (attempt === null) {
        throw new CrawlAttemptNotFoundError(validatedInput.attemptId);
      }

      this.assertFinalAttempt(job, attempt, validatedInput);
      this.insertProduct(validatedInput);
      this.updateFinalizedJob(validatedInput);
      this.refreshRunProgress(
        validatedInput.runId,
        validatedInput.finalizedAt,
      );

      return this.readFinalizationResult(
        validatedInput.runId,
        validatedInput.jobId,
      );
    });
  }

  interruptRun(input: InterruptCrawlRunInput): CrawlRunRecord {
    const validatedInput = interruptCrawlRunInputSchema.parse(input);

    return this.database.transaction(() => {
      const run = this.findRunById(validatedInput.runId);
      if (run === null) {
        throw new CrawlRunNotFoundError(validatedInput.runId);
      }
      if (run.status === 'interrupted') {
        return run;
      }
      if (run.status !== 'running') {
        throw new CrawlRunStateConflictError(run.id, run.status);
      }
      if (Date.parse(validatedInput.interruptedAt) < Date.parse(run.startedAt)) {
        throw new CrawlRunInterruptionError(
          run.id,
          'interruption time precedes the run start',
        );
      }

      this.database.run(
        `UPDATE runs
         SET status = 'interrupted', finished_at = ?
         WHERE id = ? AND status = 'running'`,
        [validatedInput.interruptedAt, validatedInput.runId],
      );

      const interruptedRun = this.findRunById(validatedInput.runId);
      if (interruptedRun === null) {
        throw new CrawlRunNotFoundError(validatedInput.runId);
      }
      return interruptedRun;
    });
  }

  resumeRun(input: ResumeCrawlRunInput): ResumeCrawlRunResult {
    const validatedInput = resumeCrawlRunInputSchema.parse(input);

    return this.database.transaction(() => {
      const run = this.findRunById(validatedInput.runId);
      if (run === null) {
        throw new CrawlRunNotFoundError(validatedInput.runId);
      }
      if (run.status !== 'running' && run.status !== 'interrupted') {
        throw new CrawlRunStateConflictError(run.id, run.status);
      }

      const recoveredJobs = this.database
        .all(
          `UPDATE jobs
           SET status = 'pending', updated_at = ?
           WHERE run_id = ?
             AND (
               (status = 'processing' AND updated_at <= ?)
               OR status = 'failed_retryable'
             )
           RETURNING id, run_id, row_number, raw_url, normalized_url,
                     url_hash, status, attempts, last_error_code,
                     last_error_message, created_at, updated_at`,
          [
            validatedInput.resumedAt,
            validatedInput.runId,
            validatedInput.staleBefore,
          ],
        )
        .map((row) => this.jobMapper.toDomain(row))
        .sort((left, right) => left.rowNumber - right.rowNumber);

      this.database.run(
        `UPDATE runs
         SET status = 'running', finished_at = NULL
         WHERE id = ? AND status IN ('running', 'interrupted')`,
        [validatedInput.runId],
      );

      const resumedRun = this.findRunById(validatedInput.runId);
      if (resumedRun === null) {
        throw new CrawlRunNotFoundError(validatedInput.runId);
      }
      const pendingJobCount = this.listJobsByRunId(validatedInput.runId).filter(
        (job) => job.status === 'pending',
      ).length;

      return resumeCrawlRunResultSchema.parse({
        run: resumedRun,
        recoveredJobs,
        pendingJobCount,
      });
    });
  }

  findRunById(runId: string): CrawlRunRecord | null {
    const validatedRunId = z.uuid().parse(runId);
    const row = this.database.get(
      `SELECT id, started_at, finished_at, input_file, total_urls,
              successes, failures, status
       FROM runs
       WHERE id = ?`,
      [validatedRunId],
    );

    return row === undefined ? null : this.runMapper.toDomain(row);
  }

  findJobById(runId: string, jobId: string): CrawlJobRecord | null {
    const validatedRunId = z.uuid().parse(runId);
    const validatedJobId = z.uuid().parse(jobId);
    const row = this.database.get(
      `SELECT id, run_id, row_number, raw_url, normalized_url, url_hash,
              status, attempts, last_error_code, last_error_message,
              created_at, updated_at
       FROM jobs
       WHERE run_id = ? AND id = ?`,
      [validatedRunId, validatedJobId],
    );

    return row === undefined ? null : this.jobMapper.toDomain(row);
  }

  findProductByJobId(
    runId: string,
    jobId: string,
  ): CrawlProductRecord | null {
    const validatedRunId = z.uuid().parse(runId);
    const validatedJobId = z.uuid().parse(jobId);
    const row = this.database.get(
      `SELECT products.job_id, products.title, products.normal_price,
              products.discount_price, products.product_url,
              products.image_url, products.status, products.error_message,
              products.created_at, products.updated_at
       FROM products
       INNER JOIN jobs ON jobs.id = products.job_id
       WHERE jobs.run_id = ? AND products.job_id = ?`,
      [validatedRunId, validatedJobId],
    );

    return row === undefined ? null : this.productMapper.toDomain(row);
  }

  listAttemptsByJobId(runId: string, jobId: string): CrawlAttemptRecord[] {
    const validatedRunId = z.uuid().parse(runId);
    const validatedJobId = z.uuid().parse(jobId);
    return this.database
      .all(
        `SELECT attempts.id, attempts.job_id, attempts.attempt_number,
                attempts.started_at, attempts.finished_at,
                attempts.duration_ms, attempts.retry_delay_ms,
                attempts.retry_delay_source, attempts.requested_url,
                attempts.final_url, attempts.document_status,
                attempts.item_response_status, attempts.item_response_state,
                attempts.retry_after, attempts.outcome_kind,
                attempts.error_code, attempts.error_message,
                attempts.retry_decision, attempts.created_at
         FROM attempts
         INNER JOIN jobs ON jobs.id = attempts.job_id
         WHERE jobs.run_id = ? AND attempts.job_id = ?
         ORDER BY attempts.attempt_number`,
        [validatedRunId, validatedJobId],
      )
      .map((row) => this.attemptMapper.toDomain(row));
  }

  listJobsByRunId(runId: string): CrawlJobRecord[] {
    const validatedRunId = z.uuid().parse(runId);
    return this.database
      .all(
        `SELECT id, run_id, row_number, raw_url, normalized_url, url_hash,
                status, attempts, last_error_code, last_error_message,
                created_at, updated_at
         FROM jobs
         WHERE run_id = ?
         ORDER BY row_number`,
        [validatedRunId],
      )
      .map((row) => this.jobMapper.toDomain(row));
  }

  listInputRowsByRunId(runId: string): InputRowRecord[] {
    const validatedRunId = z.uuid().parse(runId);
    return this.database
      .all(
        `SELECT run_id, row_number, raw_url, normalized_url, job_id,
                duplicate_of_row_number, created_at
         FROM input_rows
         WHERE run_id = ?
         ORDER BY row_number`,
        [validatedRunId],
      )
      .map((row) => this.inputRowMapper.toDomain(row));
  }

  private insertRun(input: CreateCrawlRunInput): void {
    this.database.run(
      `INSERT INTO runs
        (id, started_at, finished_at, input_file, total_urls,
         successes, failures, status)
       VALUES (?, ?, NULL, ?, ?, 0, 0, 'running')`,
      [input.id, input.startedAt, input.inputFile, input.totalUrls],
    );
  }

  private insertJob(
    input: CreateCrawlRunInput,
    job: CreateCrawlRunInput['jobs'][number],
  ): void {
    this.database.run(
      `INSERT INTO jobs
        (id, run_id, row_number, raw_url, normalized_url, url_hash,
         status, attempts, last_error_code, last_error_message,
         created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
      [
        job.id,
        input.id,
        job.rowNumber,
        job.rawUrl,
        job.normalizedUrl,
        job.urlHash,
        job.status,
        job.lastErrorCode,
        job.lastErrorMessage,
        input.startedAt,
        input.startedAt,
      ],
    );
  }

  private insertInputRow(
    input: CreateCrawlRunInput,
    row: CreateCrawlRunInput['inputRows'][number],
  ): void {
    this.database.run(
      `INSERT INTO input_rows
        (run_id, row_number, raw_url, normalized_url, job_id,
         duplicate_of_row_number, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        input.id,
        row.rowNumber,
        row.rawUrl,
        row.normalizedUrl,
        row.jobId,
        row.duplicateOfRowNumber,
        input.startedAt,
      ],
    );
  }

  private insertAttempt(input: RecordCrawlAttemptInput): void {
    const { attempt } = input;
    const error = attempt.outcome.kind === 'failure' ? attempt.outcome.error : null;

    this.database.run(
      `INSERT INTO attempts
        (id, job_id, attempt_number, started_at, finished_at, duration_ms,
         retry_delay_ms, retry_delay_source, requested_url, final_url,
         document_status, item_response_status, item_response_state,
         retry_after, outcome_kind, error_code, error_message,
         retry_decision, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.id,
        input.jobId,
        attempt.attemptNumber,
        input.startedAt,
        input.finishedAt,
        attempt.durationMs,
        attempt.retryDelay?.durationMs ?? null,
        attempt.retryDelay?.source ?? null,
        attempt.diagnostics.requestedUrl,
        attempt.diagnostics.finalUrl,
        attempt.diagnostics.documentStatus,
        attempt.diagnostics.itemResponseStatus,
        attempt.diagnostics.itemResponseState,
        attempt.diagnostics.retryAfter,
        attempt.outcome.kind,
        error?.code ?? null,
        error?.message ?? null,
        attempt.retryDecision.reason,
        input.recordedAt,
      ],
    );
  }

  private requireRecordableJob(input: {
    runId: string;
    jobId: string;
    attempt: { attemptNumber: number };
  }): CrawlJobRecord {
    const job = this.findJobById(input.runId, input.jobId);
    if (job === null) {
      throw new CrawlJobNotFoundError(input.runId, input.jobId);
    }
    if (job.status !== 'processing') {
      throw new CrawlJobStateConflictError(job.id, 'processing', job.status);
    }

    const expectedAttemptNumber = job.attempts + 1;
    if (input.attempt.attemptNumber !== expectedAttemptNumber) {
      throw new CrawlAttemptSequenceError(
        job.id,
        expectedAttemptNumber,
        input.attempt.attemptNumber,
      );
    }

    return job;
  }

  private updateJobAfterAttempt(input: RecordCrawlAttemptInput): void {
    const error =
      input.attempt.outcome.kind === 'failure'
        ? input.attempt.outcome.error
        : null;

    this.database.run(
      `UPDATE jobs
       SET attempts = ?, last_error_code = ?, last_error_message = ?,
           updated_at = ?
       WHERE id = ? AND run_id = ? AND status = 'processing'`,
      [
        input.attempt.attemptNumber,
        error?.code ?? null,
        error?.message ?? null,
        input.finishedAt,
        input.jobId,
        input.runId,
      ],
    );
  }

  private findAttemptById(attemptId: string): CrawlAttemptRecord | null {
    const row = this.database.get(
      `SELECT id, job_id, attempt_number, started_at, finished_at, duration_ms,
              retry_delay_ms, retry_delay_source, requested_url, final_url,
              document_status, item_response_status, item_response_state,
              retry_after, outcome_kind, error_code, error_message,
              retry_decision, created_at
       FROM attempts
       WHERE id = ?`,
      [attemptId],
    );

    return row === undefined ? null : this.attemptMapper.toDomain(row);
  }

  private assertFinalAttempt(
    job: CrawlJobRecord,
    attempt: CrawlAttemptRecord,
    input: FinalizeCrawlJobInput,
  ): void {
    if (attempt.jobId !== job.id || attempt.attemptNumber !== job.attempts) {
      throw new CrawlJobFinalizationError(
        job.id,
        'the selected attempt is not the latest job attempt',
      );
    }
    if (attempt.retryDecisionReason === 'RETRY_ALLOWED') {
      throw new CrawlJobFinalizationError(
        job.id,
        'the selected attempt still allows a retry',
      );
    }
    if (Date.parse(input.finalizedAt) < Date.parse(attempt.finishedAt)) {
      throw new CrawlJobFinalizationError(
        job.id,
        'the finalization time precedes the selected attempt',
      );
    }
    if (attempt.outcomeKind !== input.outcome.kind) {
      throw new CrawlJobFinalizationError(
        job.id,
        'the persisted attempt outcome does not match the final result',
      );
    }
    if (
      input.outcome.kind === 'failure' &&
      (attempt.errorCode !== input.outcome.error.code ||
        attempt.errorMessage !== input.outcome.error.message)
    ) {
      throw new CrawlJobFinalizationError(
        job.id,
        'the persisted attempt error does not match the final result',
      );
    }
  }

  private insertProduct(input: FinalizeCrawlJobInput): void {
    const { result } = input.outcome;

    this.database.run(
      `INSERT INTO products
        (job_id, title, normal_price, discount_price, product_url, image_url,
         status, error_message, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(job_id) DO UPDATE SET
         title = excluded.title,
         normal_price = excluded.normal_price,
         discount_price = excluded.discount_price,
         product_url = excluded.product_url,
         image_url = excluded.image_url,
         status = excluded.status,
         error_message = excluded.error_message,
         updated_at = excluded.updated_at`,
      [
        input.jobId,
        result.title,
        result.normal_price,
        result.discount_price,
        result.product_url,
        result.image_url,
        result.status,
        result.error_message,
        input.finalizedAt,
        input.finalizedAt,
      ],
    );
  }

  private updateFinalizedJob(input: FinalizeCrawlJobInput): void {
    const error = input.outcome.kind === 'failure' ? input.outcome.error : null;
    const status =
      input.outcome.kind === 'success'
        ? 'success'
        : input.outcome.error.retryable
          ? 'failed_retryable'
          : 'failed_permanent';

    this.database.run(
      `UPDATE jobs
       SET status = ?, last_error_code = ?, last_error_message = ?,
           updated_at = ?
       WHERE id = ? AND run_id = ? AND status = 'processing'`,
      [
        status,
        error?.code ?? null,
        error?.message ?? null,
        input.finalizedAt,
        input.jobId,
        input.runId,
      ],
    );
  }

  private refreshRunProgress(runId: string, updatedAt: string): void {
    const progress = runProgressRowSchema.parse(
      this.database.get(
        `SELECT
           COUNT(CASE WHEN jobs.status = 'success' THEN 1 END) AS successes,
           COUNT(CASE WHEN jobs.status IN
             ('failed_retryable', 'failed_permanent') THEN 1 END) AS failures
         FROM input_rows
         INNER JOIN jobs ON jobs.id = input_rows.job_id
         WHERE input_rows.run_id = ?`,
        [runId],
      ),
    );
    const run = this.findRunById(runId);
    if (run === null) {
      throw new Error('Crawl run was not found while refreshing progress');
    }
    const completed = progress.successes + progress.failures === run.totalUrls;
    const nextStatus = completed
      ? 'completed'
      : run.status === 'running'
        ? 'running'
        : run.status;
    const finishedAt = completed
      ? updatedAt
      : run.status === 'running'
        ? null
        : run.finishedAt;

    this.database.run(
      `UPDATE runs
       SET successes = ?, failures = ?, status = ?, finished_at = ?
       WHERE id = ?`,
      [
        progress.successes,
        progress.failures,
        nextStatus,
        finishedAt,
        runId,
      ],
    );
  }

  private readFinalizationResult(
    runId: string,
    jobId: string,
  ): FinalizeCrawlJobResult {
    const run = this.findRunById(runId);
    const job = this.findJobById(runId, jobId);
    const product = this.findProductByJobId(runId, jobId);
    if (run === null || job === null || product === null) {
      throw new Error('Finalized crawl job records were not found');
    }

    return finalizeCrawlJobResultSchema.parse({ run, job, product });
  }
}
