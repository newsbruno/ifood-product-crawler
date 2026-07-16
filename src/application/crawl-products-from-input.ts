import type { UrlInputReader } from './interfaces/url-input-reader.interface.js';
import type { ProductCrawlRunner } from './interfaces/product-crawl-runner.interface.js';
import type { TaskScheduler } from './interfaces/task-scheduler.interface.js';
import type { BatchCrawlObserver } from './observability/interfaces/batch-crawl-observer.interface.js';
import { NoopBatchCrawlObserver } from './observability/noop-batch-crawl-observer.js';
import {
  batchCrawlOptionsSchema,
  type BatchCrawlOptions,
} from './schemas/batch-crawl-options.schema.js';
import {
  batchCrawlReportSchema,
  type BatchCrawlRecord,
  type BatchCrawlReport,
} from '../domain/batch-crawl-report.schema.js';
import { productCrawlOutcomeSchema, type ProductCrawlOutcome } from '../domain/product-crawl-outcome.schema.js';
import type { ProductCrawlExecution } from '../domain/product-crawl-execution.schema.js';
import type { InputUrlRecord } from '../domain/input-url-record.schema.js';

type ValidInputUrlRecord = Extract<InputUrlRecord, { status: 'valid' }>;

export class CrawlProductsFromInput {
  constructor(
    private readonly inputReader: UrlInputReader,
    private readonly productCrawlRunner: ProductCrawlRunner,
    private readonly taskScheduler: TaskScheduler,
    private readonly observer: BatchCrawlObserver = new NoopBatchCrawlObserver(),
  ) {}

  async execute(filePath: string, options: BatchCrawlOptions): Promise<BatchCrawlReport> {
    const validatedOptions = batchCrawlOptionsSchema.parse(options);
    const startedAt = performance.now();
    const inputReport = await this.inputReader.read(filePath);
    const selectedRecords = inputReport.records.slice(0, validatedOptions.limit);
    const uniqueRecords = selectedRecords.filter(
      (record): record is ValidInputUrlRecord =>
        record.status === 'valid' && record.duplicateOfRowNumber === null,
    );
    this.observer.observe({
      event: 'batch_started',
      sourceFile: inputReport.sourceFile,
      selectedRows: selectedRecords.length,
      navigationTasks: uniqueRecords.length,
    });
    let processedTasks = 0;
    let activeTasks = 0;
    let taskSuccesses = 0;
    let taskUnavailable = 0;
    let taskBlocked = 0;
    let taskFailures = 0;
    const navigationResults = await this.taskScheduler.run(
      uniqueRecords.map((record) => async () => {
        activeTasks += 1;
        this.observer.observe({
          event: 'batch_task_started',
          navigationTasks: uniqueRecords.length,
          processedTasks,
          activeTasks,
          successes: taskSuccesses,
          unavailable: taskUnavailable,
          blocked: taskBlocked,
          failures: taskFailures,
          remaining: uniqueRecords.length - processedTasks,
        });
        const execution = await this.productCrawlRunner.execute(record.normalizedUrl);

        activeTasks -= 1;
        processedTasks += 1;
        if (execution.outcome.kind === 'success') {
          taskSuccesses += 1;
        } else {
          taskFailures += 1;
          if (this.isUnavailable(execution.outcome)) {
            taskUnavailable += 1;
          } else if (execution.outcome.error.code === 'BLOCKED') {
            taskBlocked += 1;
          }
        }
        this.observer.observe({
          event: 'batch_progress',
          navigationTasks: uniqueRecords.length,
          processedTasks,
          activeTasks,
          successes: taskSuccesses,
          unavailable: taskUnavailable,
          blocked: taskBlocked,
          failures: taskFailures,
          remaining: uniqueRecords.length - processedTasks,
        });

        return execution;
      }),
    );
    const resultsByUrl = new Map(
      uniqueRecords.map((record, index) => [record.normalizedUrl, navigationResults[index]!] as const),
    );
    const records = selectedRecords.map((record) => this.createRecord(record, resultsByUrl));
    const successes = records.filter((record) => record.outcome.kind === 'success').length;
    const unavailable = records.filter((record) => this.isUnavailable(record.outcome)).length;
    const blocked = records.filter(
      (record) => record.outcome.kind === 'failure' && record.outcome.error.code === 'BLOCKED',
    ).length;
    const failures = records.length - successes;

    const report = batchCrawlReportSchema.parse({
      sourceFile: inputReport.sourceFile,
      requestedLimit: validatedOptions.limit,
      selectedRows: selectedRecords.length,
      navigationTasks: uniqueRecords.length,
      processedRows: records.length,
      successes,
      unavailable,
      blocked,
      failures,
      successRate: records.length === 0 ? 0 : (successes / records.length) * 100,
      elapsedMs: Math.round(performance.now() - startedAt),
      records,
    });

    this.observer.observe({
      event: 'batch_finished',
      processedRows: report.processedRows,
      successes: report.successes,
      unavailable: report.unavailable,
      blocked: report.blocked,
      failures: report.failures,
      successRate: report.successRate,
      elapsedMs: report.elapsedMs,
    });

    return report;
  }

  private isUnavailable(outcome: ProductCrawlOutcome): boolean {
    return outcome.kind === 'failure' && outcome.result.status === 'unavailable';
  }

  private createRecord(
    record: InputUrlRecord,
    resultsByUrl: Map<string, ProductCrawlExecution>,
  ): BatchCrawlRecord {
    if (record.status === 'invalid') {
      return {
        rowNumber: record.rowNumber,
        rawValue: record.rawValue,
        normalizedUrl: null,
        duplicateOfRowNumber: null,
        durationMs: 0,
        attempts: [],
        outcome: this.createFailure(
          record.rawValue,
          'INVALID_URL',
          false,
          record.errorMessage,
        ),
      };
    }

    const result = resultsByUrl.get(record.normalizedUrl);
    if (result === undefined) {
      throw new Error('Navigation result was not found');
    }

    return {
      rowNumber: record.rowNumber,
      rawValue: record.rawValue,
      normalizedUrl: record.normalizedUrl,
      duplicateOfRowNumber: record.duplicateOfRowNumber,
      durationMs: result.totalDurationMs,
      attempts: result.attempts,
      outcome: result.outcome,
    };
  }

  private createFailure(
    productUrl: string,
    code: 'INVALID_URL' | 'NETWORK',
    retryable: boolean,
    message: string,
  ): ProductCrawlOutcome {
    return productCrawlOutcomeSchema.parse({
      kind: 'failure',
      result: {
        title: null,
        normal_price: null,
        discount_price: null,
        product_url: productUrl,
        image_url: null,
        status: 'error',
        error_message: message,
      },
      error: { code, retryable, message },
    });
  }
}
