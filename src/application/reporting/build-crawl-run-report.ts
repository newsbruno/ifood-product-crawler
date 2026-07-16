import type { CrawlAttemptRecord } from '../../domain/persistence/crawl-attempt-record.schema.js';
import type { CrawlJobRecord } from '../../domain/persistence/crawl-job-record.schema.js';
import type { CrawlProductRecord } from '../../domain/persistence/crawl-product-record.schema.js';
import type { InputRowRecord } from '../../domain/persistence/input-row-record.schema.js';
import type { ProductResult } from '../../domain/product-result.schema.js';
import type { CrawlerStore } from '../persistence/interfaces/crawler-store.interface.js';
import { CrawlRunReportDataError } from './errors/crawl-run-report-data.error.js';
import { CrawlRunReportNotReadyError } from './errors/crawl-run-report-not-ready.error.js';
import {
  buildCrawlRunReportInputSchema,
  type BuildCrawlRunReportInput,
} from './schemas/build-crawl-run-report-input.schema.js';
import {
  crawlRunExportRowSchema,
  type CrawlRunExportRow,
} from './schemas/crawl-run-export-row.schema.js';
import {
  crawlRunReportSchema,
  type CrawlRunReport,
} from './schemas/crawl-run-report.schema.js';

export class BuildCrawlRunReport {
  constructor(private readonly store: CrawlerStore) {}

  execute(input: BuildCrawlRunReportInput): CrawlRunReport {
    const { runId, allowPartial, asOf } = buildCrawlRunReportInputSchema.parse(input);
    const run = this.store.findRunById(runId);
    if (run === null) {
      throw new CrawlRunReportDataError(`Run ${runId} was not found`);
    }
    if (!allowPartial && (run.status !== 'completed' || run.finishedAt === null)) {
      throw new CrawlRunReportNotReadyError(run.id, run.status);
    }
    const finishedAt = run.finishedAt ?? asOf ?? new Date().toISOString();

    const jobs = this.store.listJobsByRunId(run.id);
    const inputRows = this.store.listInputRowsByRunId(run.id);
    const jobsById = new Map(jobs.map((job) => [job.id, job]));
    const productsByJobId = new Map<string, CrawlProductRecord | null>();
    const attemptsByJobId = new Map<string, CrawlAttemptRecord[]>();
    const rows = inputRows.map((inputRow) => {
      const job = jobsById.get(inputRow.jobId);
      if (job === undefined) {
        throw new CrawlRunReportDataError(
          `Input row ${inputRow.rowNumber} references a missing job`,
        );
      }
      const product = this.getProduct(run.id, job.id, productsByJobId);
      return this.createExportRow(inputRow, job, product);
    });

    jobs.forEach((job) => {
      attemptsByJobId.set(
        job.id,
        this.store.listAttemptsByJobId(run.id, job.id),
      );
    });

    const processed = run.successes + run.failures;
    const elapsedMs = Math.max(
      0,
      Date.parse(finishedAt) - Date.parse(run.startedAt),
    );
    const jobDurations = [...attemptsByJobId.values()]
      .filter((attempts) => attempts.length > 0)
      .map((attempts) =>
        attempts.reduce(
          (total, attempt) =>
            total +
            attempt.durationMs +
            (attempt.retryDelay?.durationMs ?? 0),
          0,
        ),
      );
    const totalAttempts = [...attemptsByJobId.values()].reduce(
      (total, attempts) => total + attempts.length,
      0,
    );

    const unavailableCount = jobs.filter(
      (job) => job.status !== 'success' && this.isUnavailableCode(job.lastErrorCode),
    ).length;
    const invalidUrlCount = jobs.filter(
      (job) => job.lastErrorCode === 'INVALID_URL',
    ).length;
    const blockedUnresolvedCount = jobs.filter(
      (job) =>
        job.status !== 'success' &&
        job.status !== 'failed_permanent' &&
        job.lastErrorCode === 'BLOCKED',
    ).length;
    const resolvedCount = jobs.filter(
      (job) => job.status === 'success' || job.status === 'failed_permanent',
    ).length;
    const extractableCount = jobs.length - unavailableCount - invalidUrlCount;

    return crawlRunReportSchema.parse({
      summary: {
        run_id: run.id,
        input_file: run.inputFile,
        status: run.status,
        started_at: run.startedAt,
        finished_at: finishedAt,
        total_input: inputRows.length,
        total_unique: jobs.length,
        processed,
        successes: run.successes,
        failures: run.failures,
        unavailable_count: unavailableCount,
        invalid_url_count: invalidUrlCount,
        blocked_unresolved_count: blockedUnresolvedCount,
        resolved_count: resolvedCount,
        success_rate: processed === 0 ? 0 : (run.successes / processed) * 100,
        resolution_rate:
          jobs.length === 0 ? 0 : (resolvedCount / jobs.length) * 100,
        extraction_rate:
          extractableCount <= 0
            ? 0
            : Math.min(100, (run.successes / extractableCount) * 100),
        block_rate:
          jobs.length === 0 ? 0 : (blockedUnresolvedCount / jobs.length) * 100,
        total_attempts: totalAttempts,
        retry_count: [...attemptsByJobId.values()].reduce(
          (total, attempts) => total + Math.max(0, attempts.length - 1),
          0,
        ),
        elapsed_ms: elapsedMs,
        average_job_duration_ms: this.average(jobDurations),
        median_job_duration_ms: this.percentile(jobDurations, 50),
        p95_job_duration_ms: this.percentile(jobDurations, 95),
        throughput_urls_per_minute:
          elapsedMs === 0 ? 0 : processed / (elapsedMs / 60_000),
        job_status_counts: this.countBy(jobs, (job) => job.status),
        failures_by_error_code: this.countFailuresByErrorCode(
          inputRows,
          jobsById,
        ),
        failures_by_http_status: this.countFailuresByHttpStatus(
          inputRows,
          jobsById,
          attemptsByJobId,
        ),
      },
      rows,
    });
  }

  private getProduct(
    runId: string,
    jobId: string,
    cache: Map<string, CrawlProductRecord | null>,
  ): CrawlProductRecord | null {
    if (!cache.has(jobId)) {
      cache.set(jobId, this.store.findProductByJobId(runId, jobId));
    }
    return cache.get(jobId) ?? null;
  }

  private createExportRow(
    inputRow: InputRowRecord,
    job: CrawlJobRecord,
    product: CrawlProductRecord | null,
  ): CrawlRunExportRow {
    const result = product?.result ?? this.createMissingProductResult(inputRow, job);
    return crawlRunExportRowSchema.parse({
      row_number: inputRow.rowNumber,
      source_url: inputRow.rawUrl,
      duplicate_of_row_number: inputRow.duplicateOfRowNumber,
      ...result,
    });
  }

  private createMissingProductResult(
    inputRow: InputRowRecord,
    job: CrawlJobRecord,
  ): ProductResult {
    if (job.status === 'success') {
      throw new CrawlRunReportDataError(
        `Successful job ${job.id} does not have a product`,
      );
    }
    return {
      title: null,
      normal_price: null,
      discount_price: null,
      product_url: inputRow.normalizedUrl ?? inputRow.rawUrl,
      image_url: null,
      status: this.isUnavailableCode(job.lastErrorCode) ? 'unavailable' : 'error',
      error_message:
        job.lastErrorMessage ??
        (job.status === 'pending' || job.status === 'processing'
          ? 'Not processed yet'
          : `Job finished with status ${job.status}`),
    };
  }

  private isUnavailableCode(code: string | null): boolean {
    return code === 'NOT_FOUND' || code === 'UNAVAILABLE';
  }

  private isProcessedFailure(job: CrawlJobRecord | undefined): boolean {
    return (
      job?.status === 'failed_retryable' || job?.status === 'failed_permanent'
    );
  }

  private countFailuresByErrorCode(
    inputRows: InputRowRecord[],
    jobsById: Map<string, CrawlJobRecord>,
  ): Record<string, number> {
    return this.countBy(
      inputRows.filter((row) => this.isProcessedFailure(jobsById.get(row.jobId))),
      (row) => jobsById.get(row.jobId)?.lastErrorCode ?? 'UNKNOWN',
    );
  }

  private countFailuresByHttpStatus(
    inputRows: InputRowRecord[],
    jobsById: Map<string, CrawlJobRecord>,
    attemptsByJobId: Map<string, CrawlAttemptRecord[]>,
  ): Record<string, number> {
    const statuses = inputRows.flatMap((row) => {
      const job = jobsById.get(row.jobId);
      if (!this.isProcessedFailure(job)) {
        return [];
      }
      const attempts = attemptsByJobId.get(job!.id) ?? [];
      const lastAttempt = attempts.at(-1);
      const status =
        lastAttempt?.diagnostics.itemResponseStatus ??
        lastAttempt?.diagnostics.documentStatus;
      return [status === null || status === undefined ? 'UNKNOWN' : String(status)];
    });
    return this.countBy(statuses, (status) => status);
  }

  private countBy<Item>(
    items: Item[],
    keySelector: (item: Item) => string,
  ): Record<string, number> {
    return items.reduce<Record<string, number>>((counts, item) => {
      const key = keySelector(item);
      counts[key] = (counts[key] ?? 0) + 1;
      return counts;
    }, {});
  }

  private average(values: number[]): number {
    if (values.length === 0) {
      return 0;
    }
    return values.reduce((total, value) => total + value, 0) / values.length;
  }

  private percentile(values: number[], percentile: number): number {
    if (values.length === 0) {
      return 0;
    }
    const ordered = [...values].sort((left, right) => left - right);
    const index = Math.max(0, Math.ceil((percentile / 100) * ordered.length) - 1);
    return ordered[index] ?? 0;
  }
}
