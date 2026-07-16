import { z } from 'zod';

import { crawlRunReportSchema } from './crawl-run-report.schema.js';

export const exportCrawlRunReportInputSchema = z.object({
  report: crawlRunReportSchema,
  outputDirectory: z.string().trim().min(1),
});

export type ExportCrawlRunReportInput = z.infer<
  typeof exportCrawlRunReportInputSchema
>;
