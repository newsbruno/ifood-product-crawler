import { z } from 'zod';

export const exportCrawlRunReportResultSchema = z.object({
  productsJsonPath: z.string().trim().min(1),
  productsCsvPath: z.string().trim().min(1),
  summaryJsonPath: z.string().trim().min(1),
  summaryTextPath: z.string().trim().min(1),
});

export type ExportCrawlRunReportResult = z.infer<
  typeof exportCrawlRunReportResultSchema
>;
