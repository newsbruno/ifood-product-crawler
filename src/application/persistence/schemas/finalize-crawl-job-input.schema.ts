import { z } from 'zod';

import { productCrawlOutcomeSchema } from '../../../domain/product-crawl-outcome.schema.js';

export const finalizeCrawlJobInputSchema = z.object({
  runId: z.uuid(),
  jobId: z.uuid(),
  attemptId: z.uuid(),
  finalizedAt: z.string().datetime(),
  outcome: productCrawlOutcomeSchema,
});

export type FinalizeCrawlJobInput = z.infer<
  typeof finalizeCrawlJobInputSchema
>;
