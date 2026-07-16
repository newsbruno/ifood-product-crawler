import { z } from 'zod';

import { productCrawlDiagnosticsSchema } from './product-crawl-diagnostics.schema.js';
import { productCrawlOutcomeSchema } from './product-crawl-outcome.schema.js';
import { retryDelaySchema } from './retry-delay.schema.js';
import { retryDecisionSchema } from './retry-decision.schema.js';

export const productCrawlAttemptSchema = z
  .object({
    attemptNumber: z.number().int().positive(),
    durationMs: z.number().int().nonnegative(),
    diagnostics: productCrawlDiagnosticsSchema,
    retryDecision: retryDecisionSchema,
    retryDelay: retryDelaySchema.nullable(),
    outcome: productCrawlOutcomeSchema,
  })
  .superRefine((attempt, context) => {
    if (attempt.retryDecision.retry && attempt.retryDelay === null) {
      context.addIssue({
        code: 'custom',
        message: 'A retrying attempt requires a retry delay.',
        path: ['retryDelay'],
      });
    }

    if (!attempt.retryDecision.retry && attempt.retryDelay !== null) {
      context.addIssue({
        code: 'custom',
        message: 'A stopping attempt cannot contain a retry delay.',
        path: ['retryDelay'],
      });
    }
  });

export type ProductCrawlAttempt = z.infer<typeof productCrawlAttemptSchema>;
