import { z } from 'zod';

import { productResultSchema } from '../product-result.schema.js';

export const crawlProductRecordSchema = z.object({
  jobId: z.uuid(),
  result: productResultSchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type CrawlProductRecord = z.infer<typeof crawlProductRecordSchema>;
