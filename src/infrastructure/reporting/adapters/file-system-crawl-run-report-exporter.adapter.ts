import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

import { executionSummaryTextFromRunSummary } from '../../../application/reporting/format-execution-summary-text.js';
import type { CrawlRunReportExporter } from '../../../application/reporting/interfaces/crawl-run-report-exporter.interface.js';
import {
  exportCrawlRunReportInputSchema,
  type ExportCrawlRunReportInput,
} from '../../../application/reporting/schemas/export-crawl-run-report-input.schema.js';
import {
  exportCrawlRunReportResultSchema,
  type ExportCrawlRunReportResult,
} from '../../../application/reporting/schemas/export-crawl-run-report-result.schema.js';

interface OutputRow {
  row_number: number;
  source_url: string;
  duplicate_of_row_number: number | null;
  title: string | null;
  normal_price: string | null;
  discount_price: string | null;
  product_url: string;
  image_url: string | null;
  status: 'success' | 'error';
  error_code: string | null;
  error_message: string | null;
}

const csvColumns: readonly (keyof OutputRow)[] = [
  'row_number',
  'source_url',
  'duplicate_of_row_number',
  'title',
  'normal_price',
  'discount_price',
  'product_url',
  'image_url',
  'status',
  'error_code',
  'error_message',
] as const;

export class FileSystemCrawlRunReportExporterAdapter
  implements CrawlRunReportExporter
{
  async export(
    input: ExportCrawlRunReportInput,
  ): Promise<ExportCrawlRunReportResult> {
    const { report, outputDirectory } = exportCrawlRunReportInputSchema.parse(input);
    const directory = resolve(outputDirectory);
    const productsJsonPath = resolve(directory, 'products_output.json');
    const productsCsvPath = resolve(directory, 'products_output.csv');
    const summaryJsonPath = resolve(directory, 'execution_summary.json');
    const summaryTextPath = resolve(directory, 'execution_summary.txt');
    await mkdir(directory, { recursive: true });

    const outputRows = report.rows.map((row) => this.toOutputRow(row));

    await Promise.all([
      writeFile(
        productsJsonPath,
        `${JSON.stringify(outputRows, null, 2)}\n`,
        'utf8',
      ),
      writeFile(productsCsvPath, this.toCsv(outputRows), 'utf8'),
      writeFile(
        summaryJsonPath,
        `${JSON.stringify(report.summary, null, 2)}\n`,
        'utf8',
      ),
      writeFile(
        summaryTextPath,
        executionSummaryTextFromRunSummary(report.summary),
        'utf8',
      ),
    ]);

    return exportCrawlRunReportResultSchema.parse({
      productsJsonPath,
      productsCsvPath,
      summaryJsonPath,
      summaryTextPath,
    });
  }

  private toOutputRow(
    row: ExportCrawlRunReportInput['report']['rows'][number],
  ): OutputRow {
    const errorCode =
      row.status === 'unavailable'
        ? 'UNAVAILABLE'
        : row.status === 'error' && row.error_message === 'Not processed yet'
          ? 'PENDING'
          : row.status === 'error' && /block/i.test(row.error_message ?? '')
            ? 'BLOCKED'
            : row.status === 'error'
              ? 'PROCESSING_ERROR'
              : null;

    return {
      row_number: row.row_number,
      source_url: row.source_url,
      duplicate_of_row_number: row.duplicate_of_row_number,
      title: row.title,
      normal_price: row.normal_price,
      discount_price: row.discount_price,
      product_url: row.product_url,
      image_url: row.image_url,
      status: row.status === 'success' ? 'success' : 'error',
      error_code: errorCode,
      error_message: row.status === 'unavailable'
        ? 'Produto indisponível'
        : row.error_message,
    };
  }

  private toCsv(rows: OutputRow[]): string {
    const lines = [csvColumns.join(',')];
    rows.forEach((row) => {
      lines.push(
        csvColumns
          .map((column) => this.escapeCsvValue(row[column]))
          .join(','),
      );
    });
    return `${lines.join('\n')}\n`;
  }

  private escapeCsvValue(value: string | number | null): string {
    if (value === null) {
      return '';
    }
    const text = String(value);
    return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  }
}
