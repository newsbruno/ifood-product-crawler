import { z } from 'zod';

export const buildCrawlRunReportInputSchema = z.object({
  runId: z.uuid(),
  allowPartial: z.boolean().default(false),
  asOf: z.string().datetime().optional(),
});

export type BuildCrawlRunReportInput = z.input<
  typeof buildCrawlRunReportInputSchema
>;
