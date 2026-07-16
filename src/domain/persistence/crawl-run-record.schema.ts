import { z } from 'zod';

import { runStatusSchema } from './run-status.schema.js';

export const crawlRunRecordSchema = z.object({
  id: z.uuid(),
  startedAt: z.string().datetime(),
  finishedAt: z.string().datetime().nullable(),
  inputFile: z.string().trim().min(1),
  totalUrls: z.number().int().nonnegative(),
  successes: z.number().int().nonnegative(),
  failures: z.number().int().nonnegative(),
  status: runStatusSchema,
});

export type CrawlRunRecord = z.infer<typeof crawlRunRecordSchema>;
