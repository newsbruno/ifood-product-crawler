import { z } from 'zod';

import { crawlRunRecordSchema } from '../../../domain/persistence/crawl-run-record.schema.js';
import { executePersistedCrawlJobResultSchema } from './execute-persisted-crawl-job-result.schema.js';

export const executePersistedCrawlRunResultSchema = z
  .object({
    run: crawlRunRecordSchema,
    concurrency: z.number().int().positive().max(10),
    claimedJobs: z.number().int().nonnegative(),
    completedJobs: z.number().int().nonnegative(),
    executions: z.array(executePersistedCrawlJobResultSchema),
  })
  .superRefine((result, context) => {
    if (result.completedJobs !== result.executions.length) {
      context.addIssue({
        code: 'custom',
        message: 'Completed job count must match persisted executions.',
        path: ['completedJobs'],
      });
    }
    if (result.claimedJobs !== result.completedJobs) {
      context.addIssue({
        code: 'custom',
        message: 'Every claimed job must complete before a result is returned.',
        path: ['claimedJobs'],
      });
    }
  });

export type ExecutePersistedCrawlRunResult = z.infer<
  typeof executePersistedCrawlRunResultSchema
>;
