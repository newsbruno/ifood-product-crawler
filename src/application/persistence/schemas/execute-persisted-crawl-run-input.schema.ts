import { z } from 'zod';

import { persistedRunConcurrencySchema } from './persisted-run-concurrency.schema.js';

export const executePersistedCrawlRunInputSchema = z.object({
  runId: z.uuid(),
  concurrency: persistedRunConcurrencySchema,
});

export type ExecutePersistedCrawlRunInput = z.infer<
  typeof executePersistedCrawlRunInputSchema
>;
