import { z } from 'zod';

export const interruptCrawlRunInputSchema = z.object({
  runId: z.uuid(),
  interruptedAt: z.string().datetime(),
});

export type InterruptCrawlRunInput = z.infer<
  typeof interruptCrawlRunInputSchema
>;
