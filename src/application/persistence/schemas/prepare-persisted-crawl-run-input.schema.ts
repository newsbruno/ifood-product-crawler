import { z } from 'zod';

export const preparePersistedCrawlRunInputSchema = z.object({
  filePath: z.string().trim().min(1),
});

export type PreparePersistedCrawlRunInput = z.infer<
  typeof preparePersistedCrawlRunInputSchema
>;
