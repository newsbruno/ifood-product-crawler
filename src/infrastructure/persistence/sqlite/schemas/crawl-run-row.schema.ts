import { z } from 'zod';

import { runStatusSchema } from '../../../../domain/persistence/run-status.schema.js';

export const crawlRunRowSchema = z.object({
  id: z.string().trim().min(1),
  started_at: z.string().datetime(),
  finished_at: z.string().datetime().nullable(),
  input_file: z.string().trim().min(1),
  total_urls: z.number().int().nonnegative(),
  successes: z.number().int().nonnegative(),
  failures: z.number().int().nonnegative(),
  status: runStatusSchema,
});

export type CrawlRunRow = z.infer<typeof crawlRunRowSchema>;
