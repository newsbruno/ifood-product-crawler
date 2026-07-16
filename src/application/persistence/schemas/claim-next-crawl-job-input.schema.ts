import { z } from 'zod';

export const claimNextCrawlJobInputSchema = z.object({
  runId: z.uuid(),
  claimedAt: z.string().datetime(),
});

export type ClaimNextCrawlJobInput = z.infer<
  typeof claimNextCrawlJobInputSchema
>;
