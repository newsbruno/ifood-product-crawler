import { z } from 'zod';

import { productCrawlAttemptSchema } from '../../../domain/product-crawl-attempt.schema.js';

export const recordCrawlAttemptInputSchema = z
  .object({
    id: z.uuid(),
    runId: z.uuid(),
    jobId: z.uuid(),
    startedAt: z.string().datetime(),
    finishedAt: z.string().datetime(),
    recordedAt: z.string().datetime(),
    attempt: productCrawlAttemptSchema,
  })
  .refine(
    (input) => Date.parse(input.finishedAt) >= Date.parse(input.startedAt),
    {
      message: 'Attempt finish time cannot precede its start time.',
      path: ['finishedAt'],
    },
  );

export type RecordCrawlAttemptInput = z.infer<
  typeof recordCrawlAttemptInputSchema
>;
