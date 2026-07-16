import { z } from 'zod';

import { browserNameSchema } from '../../infrastructure/playwright/browser-name.schema.js';
import { persistedRunConcurrencySchema } from '../../application/persistence/schemas/persisted-run-concurrency.schema.js';

export const supervisedCrawlArgumentsSchema = z.object({
  filePath: z.string().trim().min(1),
  databasePath: z.string().trim().min(1),
  browserName: browserNameSchema,
  concurrency: z.coerce.number().pipe(persistedRunConcurrencySchema),
  maxStarts: z.coerce.number().int().positive().max(100),
  intervalMs: z.coerce.number().int().positive().max(60_000),
  staleAfterMs: z.coerce.number().int().positive().max(86_400_000),
  cooldownMs: z.coerce.number().int().positive().max(86_400_000),
  maxCycles: z.coerce.number().int().min(0).max(1000),
  budgetMs: z.coerce.number().int().positive().max(604_800_000).nullable(),
  probeUrl: z.string().trim().url().nullable(),
});

export type SupervisedCrawlArguments = z.infer<
  typeof supervisedCrawlArgumentsSchema
>;
