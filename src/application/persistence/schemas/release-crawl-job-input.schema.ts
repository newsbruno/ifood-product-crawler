import { z } from 'zod';

export const releaseCrawlJobInputSchema = z.object({
  runId: z.uuid(),
  jobId: z.uuid(),
  releasedAt: z.string().datetime(),
});

export type ReleaseCrawlJobInput = z.infer<
  typeof releaseCrawlJobInputSchema
>;
