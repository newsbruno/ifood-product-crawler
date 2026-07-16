import { z } from 'zod';

import { crawlJobRecordSchema } from '../../../domain/persistence/crawl-job-record.schema.js';
import { crawlRunRecordSchema } from '../../../domain/persistence/crawl-run-record.schema.js';

export const resumeCrawlRunResultSchema = z.object({
  run: crawlRunRecordSchema,
  recoveredJobs: z.array(crawlJobRecordSchema),
  pendingJobCount: z.number().int().nonnegative(),
});

export type ResumeCrawlRunResult = z.infer<
  typeof resumeCrawlRunResultSchema
>;
