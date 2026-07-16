import { z } from 'zod';

export const executePersistedCrawlJobInputSchema = z.object({
  runId: z.uuid(),
  jobId: z.uuid(),
});

export type ExecutePersistedCrawlJobInput = z.infer<
  typeof executePersistedCrawlJobInputSchema
>;
