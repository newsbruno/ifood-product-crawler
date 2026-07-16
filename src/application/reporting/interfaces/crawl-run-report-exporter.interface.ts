import type { ExportCrawlRunReportInput } from '../schemas/export-crawl-run-report-input.schema.js';
import type { ExportCrawlRunReportResult } from '../schemas/export-crawl-run-report-result.schema.js';

export interface CrawlRunReportExporter {
  export(input: ExportCrawlRunReportInput): Promise<ExportCrawlRunReportResult>;
}
