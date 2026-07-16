import { z } from 'zod';

import { runStatusSchema } from '../../domain/persistence/run-status.schema.js';
import { exportCrawlRunReportResultSchema } from '../../application/reporting/schemas/export-crawl-run-report-result.schema.js';

export const persistedCrawlOutputSchema = z.object({
  mode: z.enum(['create', 'resume']),
  runId: z.uuid(),
  databasePath: z.string().trim().min(1),
  status: runStatusSchema,
  totalUrls: z.number().int().nonnegative(),
  successes: z.number().int().nonnegative(),
  failures: z.number().int().nonnegative(),
  successRate: z.number().min(0).max(100),
  claimedJobs: z.number().int().nonnegative(),
  completedJobs: z.number().int().nonnegative(),
  recoveredJobs: z.number().int().nonnegative(),
  sourceFile: z.string().trim().min(1).nullable(),
  artifacts: exportCrawlRunReportResultSchema.nullable(),
});

export type PersistedCrawlOutput = z.infer<
  typeof persistedCrawlOutputSchema
>;
