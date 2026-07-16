import { z } from 'zod';

import { crawlErrorCodes } from '../../../../domain/classified-error.schema.js';
import { persistedJobStatusSchema } from '../../../../domain/persistence/job-status.schema.js';

export const crawlJobRowSchema = z.object({
  id: z.string().trim().min(1),
  run_id: z.string().trim().min(1),
  row_number: z.number().int().positive(),
  raw_url: z.string().trim().min(1),
  normalized_url: z.string().nullable(),
  url_hash: z.string().regex(/^[a-f0-9]{64}$/),
  status: persistedJobStatusSchema,
  attempts: z.number().int().nonnegative(),
  last_error_code: z.enum(crawlErrorCodes).nullable(),
  last_error_message: z.string().trim().min(1).nullable(),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
});

export type CrawlJobRow = z.infer<typeof crawlJobRowSchema>;
