import { z } from 'zod';

import { crawlJobRecordSchema } from '../../../domain/persistence/crawl-job-record.schema.js';
import { crawlRunRecordSchema } from '../../../domain/persistence/crawl-run-record.schema.js';
import { inputRowRecordSchema } from '../../../domain/persistence/input-row-record.schema.js';

export const createCrawlRunResultSchema = z.object({
  run: crawlRunRecordSchema,
  jobs: z.array(crawlJobRecordSchema),
  inputRows: z.array(inputRowRecordSchema),
});

export type CreateCrawlRunResult = z.infer<
  typeof createCrawlRunResultSchema
>;
