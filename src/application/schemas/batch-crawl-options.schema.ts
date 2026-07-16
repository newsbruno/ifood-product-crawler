import { z } from 'zod';

export const batchCrawlOptionsSchema = z.object({
  limit: z.number().int().positive().max(1_000),
});

export type BatchCrawlOptions = z.infer<typeof batchCrawlOptionsSchema>;
