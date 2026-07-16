import { describe, expect, it } from 'vitest';

import type { ProductCrawlRunner } from '../interfaces/product-crawl-runner.interface.js';
import type { TaskScheduler } from '../interfaces/task-scheduler.interface.js';
import type { UrlInputReader } from '../interfaces/url-input-reader.interface.js';
import type { BatchCrawlObserver } from '../observability/interfaces/batch-crawl-observer.interface.js';
import type { BatchCrawlEvent } from '../observability/schemas/batch-crawl-event.schema.js';
import type { UrlInputReport } from '../schemas/url-input-report.schema.js';
import { CrawlProductsFromInput } from '../crawl-products-from-input.js';
import type { ProductCrawlExecution } from '../../domain/product-crawl-execution.schema.js';
import type { ProductCrawlOutcome } from '../../domain/product-crawl-outcome.schema.js';

class StubInputReader implements UrlInputReader {
  constructor(private readonly report: UrlInputReport) {}

  async read(): Promise<UrlInputReport> {
    return this.report;
  }
}

class ImmediateTaskScheduler implements TaskScheduler {
  async run<Result>(tasks: Array<() => Promise<Result>>): Promise<Result[]> {
    return Promise.all(tasks.map((task) => task()));
  }
}

class RecordingProductCrawlRunner implements ProductCrawlRunner {
  readonly urls: string[] = [];

  async execute(url: string): Promise<ProductCrawlExecution> {
    this.urls.push(url);

    const outcome: ProductCrawlOutcome = url.includes('unavailable') ? {
      kind: 'failure',
      result: {
        title: null,
        normal_price: null,
        discount_price: null,
        product_url: url,
        image_url: null,
        status: 'unavailable',
        error_message: 'Product unavailable',
      },
      error: {
        code: 'UNAVAILABLE',
        retryable: false,
        message: 'Product unavailable',
      },
    } : url.includes('blocked') ? {
      kind: 'failure',
      result: {
        title: null,
        normal_price: null,
        discount_price: null,
        product_url: url,
        image_url: null,
        status: 'error',
        error_message: 'Product request blocked',
      },
      error: {
        code: 'BLOCKED',
        retryable: true,
        message: 'Product request blocked',
      },
    } : url.includes('fails') ? {
      kind: 'failure',
      result: {
        title: null,
        normal_price: null,
        discount_price: null,
        product_url: url,
        image_url: null,
        status: 'error',
        error_message: 'Unexpected crawl failure',
      },
      error: {
        code: 'NETWORK',
        retryable: true,
        message: 'Unexpected crawl failure',
      },
    } : {
      kind: 'success',
      result: {
        title: `Product ${this.urls.length}`,
        normal_price: 'R$ 10,00',
        discount_price: null,
        product_url: url,
        image_url: null,
        status: 'success',
        error_message: null,
      },
    };

    return {
      totalDurationMs: 10,
      attempts: [
        {
          attemptNumber: 1,
          durationMs: 10,
          diagnostics: {
            requestedUrl: url,
            finalUrl: url,
            documentStatus: 200,
            itemResponseStatus: 200,
            itemResponseState: 'received',
            retryAfter: null,
          },
          retryDecision: outcome.kind === 'success'
            ? { retry: false, reason: 'SUCCESS' }
            : { retry: false, reason: 'ATTEMPT_LIMIT_REACHED' },
          retryDelay: null,
          outcome,
        },
      ],
      outcome,
    };
  }
}

class RecordingBatchCrawlObserver implements BatchCrawlObserver {
  readonly events: BatchCrawlEvent[] = [];

  observe(event: BatchCrawlEvent): void {
    this.events.push(event);
  }
}

const firstUrl = 'https://example.com/product?item=1';
const secondUrl = 'https://example.com/product?item=2';
const failingUrl = 'https://example.com/fails?item=3';

function createInputReport(): UrlInputReport {
  return {
    sourceFile: 'products.xlsx',
    sheetName: 'Products',
    columnName: 'url',
    totalDataRows: 5,
    emptyRows: 0,
    validRows: 4,
    invalidRows: 1,
    duplicateRows: 1,
    uniqueUrls: 3,
    records: [
      {
        rowNumber: 2,
        rawValue: firstUrl,
        normalizedUrl: firstUrl,
        status: 'valid',
        duplicateOfRowNumber: null,
        errorMessage: null,
      },
      {
        rowNumber: 3,
        rawValue: firstUrl,
        normalizedUrl: firstUrl,
        status: 'valid',
        duplicateOfRowNumber: 2,
        errorMessage: null,
      },
      {
        rowNumber: 4,
        rawValue: 'invalid-url',
        normalizedUrl: null,
        status: 'invalid',
        duplicateOfRowNumber: null,
        errorMessage: 'URL is invalid',
      },
      {
        rowNumber: 5,
        rawValue: secondUrl,
        normalizedUrl: secondUrl,
        status: 'valid',
        duplicateOfRowNumber: null,
        errorMessage: null,
      },
      {
        rowNumber: 6,
        rawValue: failingUrl,
        normalizedUrl: failingUrl,
        status: 'valid',
        duplicateOfRowNumber: null,
        errorMessage: null,
      },
    ],
  };
}

describe('CrawlProductsFromInput', () => {
  it('processes unique URLs once and preserves selected row order', async () => {
    const productCrawlRunner = new RecordingProductCrawlRunner();
    const batchCrawler = new CrawlProductsFromInput(
      new StubInputReader(createInputReport()),
      productCrawlRunner,
      new ImmediateTaskScheduler(),
    );

    const report = await batchCrawler.execute('/tmp/products.xlsx', { limit: 4 });

    expect(productCrawlRunner.urls).toEqual([firstUrl, secondUrl]);
    expect(report).toMatchObject({
      requestedLimit: 4,
      selectedRows: 4,
      navigationTasks: 2,
      processedRows: 4,
      successes: 3,
      failures: 1,
      successRate: 75,
    });
    expect(report.records.map((record) => record.rowNumber)).toEqual([2, 3, 4, 5]);
    expect(report.records[1]).toMatchObject({
      duplicateOfRowNumber: 2,
      attempts: [
        {
          attemptNumber: 1,
          durationMs: 10,
          retryDecision: { retry: false, reason: 'SUCCESS' },
        },
      ],
      outcome: { kind: 'success' },
    });
    expect(report.records[2]).toMatchObject({
      attempts: [],
      outcome: {
        kind: 'failure',
        error: { code: 'INVALID_URL', retryable: false },
      },
    });
  });

  it('preserves a failed attempt without stopping the remaining batch', async () => {
    const productCrawlRunner = new RecordingProductCrawlRunner();
    const batchCrawler = new CrawlProductsFromInput(
      new StubInputReader(createInputReport()),
      productCrawlRunner,
      new ImmediateTaskScheduler(),
    );

    const report = await batchCrawler.execute('/tmp/products.xlsx', { limit: 5 });

    expect(report).toMatchObject({
      processedRows: 5,
      successes: 3,
      failures: 2,
    });
    expect(report.records[4]).toMatchObject({
      durationMs: 10,
      attempts: [
        {
          attemptNumber: 1,
          durationMs: 10,
          retryDecision: { retry: false, reason: 'ATTEMPT_LIMIT_REACHED' },
          retryDelay: null,
          outcome: {
            kind: 'failure',
            error: { code: 'NETWORK', retryable: true },
          },
        },
      ],
      outcome: {
        kind: 'failure',
        error: { code: 'NETWORK', retryable: true },
      },
    });
  });

  it('separates unavailable and blocked pages in the batch counters', async () => {
    const unavailableUrl = 'https://example.com/unavailable?item=8';
    const blockedUrl = 'https://example.com/blocked?item=9';
    const inputReport: UrlInputReport = {
      sourceFile: 'products.xlsx',
      sheetName: 'Products',
      columnName: 'url',
      totalDataRows: 3,
      emptyRows: 0,
      validRows: 3,
      invalidRows: 0,
      duplicateRows: 0,
      uniqueUrls: 3,
      records: [
        {
          rowNumber: 2,
          rawValue: firstUrl,
          normalizedUrl: firstUrl,
          status: 'valid',
          duplicateOfRowNumber: null,
          errorMessage: null,
        },
        {
          rowNumber: 3,
          rawValue: unavailableUrl,
          normalizedUrl: unavailableUrl,
          status: 'valid',
          duplicateOfRowNumber: null,
          errorMessage: null,
        },
        {
          rowNumber: 4,
          rawValue: blockedUrl,
          normalizedUrl: blockedUrl,
          status: 'valid',
          duplicateOfRowNumber: null,
          errorMessage: null,
        },
      ],
    };
    const batchCrawler = new CrawlProductsFromInput(
      new StubInputReader(inputReport),
      new RecordingProductCrawlRunner(),
      new ImmediateTaskScheduler(),
    );

    const report = await batchCrawler.execute('/tmp/products.xlsx', { limit: 3 });

    expect(report).toMatchObject({
      processedRows: 3,
      successes: 1,
      unavailable: 1,
      blocked: 1,
      failures: 2,
    });
  });

  it('reports progress whenever a unique navigation finishes', async () => {
    const observer = new RecordingBatchCrawlObserver();
    const batchCrawler = new CrawlProductsFromInput(
      new StubInputReader(createInputReport()),
      new RecordingProductCrawlRunner(),
      new ImmediateTaskScheduler(),
      observer,
    );

    await batchCrawler.execute('/tmp/products.xlsx', { limit: 5 });

    expect(observer.events).toEqual([
      {
        event: 'batch_started',
        sourceFile: 'products.xlsx',
        selectedRows: 5,
        navigationTasks: 3,
      },
      {
        event: 'batch_task_started',
        navigationTasks: 3,
        processedTasks: 0,
        activeTasks: 1,
        successes: 0,
        unavailable: 0,
        blocked: 0,
        failures: 0,
        remaining: 3,
      },
      {
        event: 'batch_task_started',
        navigationTasks: 3,
        processedTasks: 0,
        activeTasks: 2,
        successes: 0,
        unavailable: 0,
        blocked: 0,
        failures: 0,
        remaining: 3,
      },
      {
        event: 'batch_task_started',
        navigationTasks: 3,
        processedTasks: 0,
        activeTasks: 3,
        successes: 0,
        unavailable: 0,
        blocked: 0,
        failures: 0,
        remaining: 3,
      },
      {
        event: 'batch_progress',
        navigationTasks: 3,
        processedTasks: 1,
        activeTasks: 2,
        successes: 1,
        unavailable: 0,
        blocked: 0,
        failures: 0,
        remaining: 2,
      },
      {
        event: 'batch_progress',
        navigationTasks: 3,
        processedTasks: 2,
        activeTasks: 1,
        successes: 2,
        unavailable: 0,
        blocked: 0,
        failures: 0,
        remaining: 1,
      },
      {
        event: 'batch_progress',
        navigationTasks: 3,
        processedTasks: 3,
        activeTasks: 0,
        successes: 2,
        unavailable: 0,
        blocked: 0,
        failures: 1,
        remaining: 0,
      },
      expect.objectContaining({
        event: 'batch_finished',
        processedRows: 5,
        successes: 3,
        unavailable: 0,
        blocked: 0,
        failures: 2,
        successRate: 60,
      }),
    ]);
  });
});
