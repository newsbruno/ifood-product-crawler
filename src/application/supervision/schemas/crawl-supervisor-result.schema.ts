import { z } from 'zod';

export const crawlSupervisorResultSchema = z.object({
  status: z.enum(['completed', 'finalized', 'exhausted', 'stopped']),
  cycles: z.number().int().nonnegative(),
  runId: z.uuid().nullable(),
});

export type CrawlSupervisorResult = z.infer<
  typeof crawlSupervisorResultSchema
>;
