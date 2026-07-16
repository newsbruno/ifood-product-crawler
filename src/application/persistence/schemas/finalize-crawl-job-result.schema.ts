import { z } from 'zod';

import { crawlJobRecordSchema } from '../../../domain/persistence/crawl-job-record.schema.js';
import { crawlProductRecordSchema } from '../../../domain/persistence/crawl-product-record.schema.js';
import { crawlRunRecordSchema } from '../../../domain/persistence/crawl-run-record.schema.js';

export const finalizeCrawlJobResultSchema = z.object({
  run: crawlRunRecordSchema,
  job: crawlJobRecordSchema,
  product: crawlProductRecordSchema,
});

export type FinalizeCrawlJobResult = z.infer<
  typeof finalizeCrawlJobResultSchema
>;
