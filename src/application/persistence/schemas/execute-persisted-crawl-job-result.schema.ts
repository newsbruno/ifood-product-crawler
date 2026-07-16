import { z } from 'zod';

import { productCrawlExecutionSchema } from '../../../domain/product-crawl-execution.schema.js';
import { finalizeCrawlJobResultSchema } from './finalize-crawl-job-result.schema.js';

export const executePersistedCrawlJobResultSchema = z.object({
  execution: productCrawlExecutionSchema,
  persistence: finalizeCrawlJobResultSchema,
});

export type ExecutePersistedCrawlJobResult = z.infer<
  typeof executePersistedCrawlJobResultSchema
>;
