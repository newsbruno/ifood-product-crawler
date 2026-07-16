import { z } from 'zod';

import { browserNameSchema } from '../../infrastructure/playwright/browser-name.schema.js';

export const crawlBatchArgumentsSchema = z.object({
  filePath: z.string().trim().min(1),
  limit: z.coerce.number().int().positive().max(1_000),
  browserName: browserNameSchema,
  concurrency: z.coerce.number().int().positive().max(10),
  maxStarts: z.coerce.number().int().positive().max(100),
  intervalMs: z.coerce.number().int().positive().max(60_000),
});
