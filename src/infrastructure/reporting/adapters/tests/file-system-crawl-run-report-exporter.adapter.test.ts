import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { crawlRunReportSchema } from '../../../../application/reporting/schemas/crawl-run-report.schema.js';
import { FileSystemCrawlRunReportExporterAdapter } from '../file-system-crawl-run-report-exporter.adapter.js';

describe('FileSystemCrawlRunReportExporterAdapter', () => {
  it('writes UTF-8 JSON, escaped CSV, and a separate summary', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'crawl-export-'));
    const report = crawlRunReportSchema.parse({
      summary: {
        run_id: '11111111-1111-4111-8111-111111111111',
        input_file: 'products.xlsx',
        status: 'completed',
        started_at: '2026-07-13T12:00:00.000Z',
        finished_at: '2026-07-13T12:01:00.000Z',
        total_input: 1,
        total_unique: 1,
        processed: 1,
        successes: 1,
        failures: 0,
        unavailable_count: 0,
        invalid_url_count: 0,
        blocked_unresolved_count: 0,
        resolved_count: 1,
        success_rate: 100,
        resolution_rate: 100,
        extraction_rate: 100,
        block_rate: 0,
        total_attempts: 1,
        retry_count: 0,
        elapsed_ms: 60_000,
        average_job_duration_ms: 1_000,
        median_job_duration_ms: 1_000,
        p95_job_duration_ms: 1_000,
        throughput_urls_per_minute: 1,
        job_status_counts: { success: 1 },
        failures_by_error_code: {},
        failures_by_http_status: {},
      },
      rows: [
        {
          row_number: 2,
          source_url: 'https://example.com/product?item=1',
          duplicate_of_row_number: null,
          title: 'Product, "special"',
          normal_price: 'R$ 10,00',
          discount_price: null,
          product_url: 'https://example.com/product?item=1',
          image_url: null,
          status: 'success',
          error_message: null,
        },
      ],
    });

    try {
      const result = await new FileSystemCrawlRunReportExporterAdapter().export({
        report,
        outputDirectory: directory,
      });

      const outputRows = JSON.parse(readFileSync(result.productsJsonPath, 'utf8'));
      expect(outputRows).toHaveLength(1);
      expect(outputRows[0]).toMatchObject({
        row_number: 2,
        title: 'Product, "special"',
        status: 'success',
        error_code: null,
      });
      expect(readFileSync(result.productsCsvPath, 'utf8')).toContain(
        '"Product, ""special"""',
      );
      expect(JSON.parse(readFileSync(result.summaryJsonPath, 'utf8'))).toEqual(
        report.summary,
      );
      const summaryText = readFileSync(result.summaryTextPath, 'utf8');
      expect(summaryText).toContain('Total de URLs na entrada: 1');
      expect(summaryText).toContain('Produtos extraídos com sucesso: 1');
      expect(summaryText).toContain('Taxa de sucesso entre as processadas: 100,0%');
      expect(summaryText).toContain('Tempo total de execução: 1 minuto');
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
