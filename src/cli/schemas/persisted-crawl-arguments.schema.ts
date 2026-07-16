import { z } from 'zod';

import { browserNameSchema } from '../../infrastructure/playwright/browser-name.schema.js';
import { persistedRunConcurrencySchema } from '../../application/persistence/schemas/persisted-run-concurrency.schema.js';

const commonArgumentsSchema = z.object({
  databasePath: z.string().trim().min(1),
  browserName: browserNameSchema,
  concurrency: z.coerce.number().pipe(persistedRunConcurrencySchema),
  maxStarts: z.coerce.number().int().positive().max(100),
  intervalMs: z.coerce.number().int().positive().max(60_000),
});

const createArgumentsSchema = commonArgumentsSchema.extend({
  mode: z.literal('create'),
  filePath: z.string().trim().min(1),
});

const resumeArgumentsSchema = commonArgumentsSchema.extend({
  mode: z.literal('resume'),
  runId: z.uuid(),
  staleAfterMs: z.coerce.number().int().positive().max(86_400_000),
});

export const persistedCrawlArgumentsSchema = z.discriminatedUnion('mode', [
  createArgumentsSchema,
  resumeArgumentsSchema,
]);

export type PersistedCrawlArguments = z.infer<
  typeof persistedCrawlArgumentsSchema
>;
