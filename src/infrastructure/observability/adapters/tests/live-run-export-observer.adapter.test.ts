import { describe, expect, it } from 'vitest';

import type { BuildCrawlRunReport } from '../../../../application/reporting/build-crawl-run-report.js';
import type { CrawlRunReportExporter } from '../../../../application/reporting/interfaces/crawl-run-report-exporter.interface.js';
import type { PersistedCrawlEvent } from '../../../../application/observability/schemas/persisted-crawl-event.schema.js';
import { LiveRunExportObserverAdapter } from '../live-run-export-observer.adapter.js';

const runId = '11111111-1111-4111-8111-111111111111';

function progressEvent(processed: number): PersistedCrawlEvent {
  return {
    event: 'run_progress',
    run_id: runId,
    occurred_at: '2026-07-15T12:00:00.000Z',
    total_input: 10,
    processed,
    successes: processed,
    failures: 0,
    remaining: 10 - processed,
    success_rate: 100,
  } as PersistedCrawlEvent;
}

class RecordingBuilder {
  readonly calls: unknown[] = [];

  execute(input: unknown): unknown {
    this.calls.push(input);
    return { summary: {}, rows: [] };
  }
}

class RecordingExporter implements CrawlRunReportExporter {
  exportCount = 0;

  async export(): Promise<never> {
    this.exportCount += 1;
    return {
      productsJsonPath: '/tmp/products_output.json',
      productsCsvPath: '/tmp/products_output.csv',
      summaryJsonPath: '/tmp/execution_summary.json',
      summaryTextPath: '/tmp/execution_summary.txt',
    } as never;
  }
}

describe('LiveRunExportObserverAdapter', () => {
  it('exports partial snapshots at most once per interval and flushes on close', async () => {
    const builder = new RecordingBuilder();
    const exporter = new RecordingExporter();
    let nowMs = 0;
    const observer = new LiveRunExportObserverAdapter(
      builder as unknown as BuildCrawlRunReport,
      exporter,
      'data/output',
      { now: () => nowMs },
      15_000,
    );

    nowMs = 20_000;
    observer.observe(progressEvent(1));
    nowMs = 25_000;
    observer.observe(progressEvent(2));
    nowMs = 40_000;
    observer.observe(progressEvent(3));
    await observer.close();

    expect(exporter.exportCount).toBe(3);
    expect(builder.calls[0]).toMatchObject({ runId, allowPartial: true });
  });

  it('reports failures through the error handler without throwing', async () => {
    const errors: unknown[] = [];
    const observer = new LiveRunExportObserverAdapter(
      {
        execute: () => {
          throw new Error('run not found');
        },
      } as unknown as BuildCrawlRunReport,
      new RecordingExporter(),
      'data/output',
      { now: () => 60_000 },
      15_000,
      (error) => errors.push(error),
    );

    observer.observe(progressEvent(1));
    await observer.close();

    expect(errors.length).toBeGreaterThan(0);
  });
});
