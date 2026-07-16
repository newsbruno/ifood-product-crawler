import { z } from 'zod';

import { crawlErrorCodes } from '../classified-error.schema.js';
import { persistedJobStatusSchema } from './job-status.schema.js';

export const crawlJobRecordSchema = z.object({
  id: z.uuid(),
  runId: z.uuid(),
  rowNumber: z.number().int().positive(),
  rawUrl: z.string().trim().min(1),
  normalizedUrl: z.url().nullable(),
  urlHash: z.string().regex(/^[a-f0-9]{64}$/),
  status: persistedJobStatusSchema,
  attempts: z.number().int().nonnegative(),
  lastErrorCode: z.enum(crawlErrorCodes).nullable(),
  lastErrorMessage: z.string().trim().min(1).nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type CrawlJobRecord = z.infer<typeof crawlJobRecordSchema>;
