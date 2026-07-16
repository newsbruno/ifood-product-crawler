import { z } from 'zod';

import { recordCrawlAttemptInputSchema } from './record-crawl-attempt-input.schema.js';

export const recordFinalCrawlAttemptInputSchema =
  recordCrawlAttemptInputSchema.refine(
    (input) => !input.attempt.retryDecision.retry,
    {
      message: 'A final attempt cannot allow another retry.',
      path: ['attempt', 'retryDecision'],
    },
  );

export type RecordFinalCrawlAttemptInput = z.infer<
  typeof recordFinalCrawlAttemptInputSchema
>;
