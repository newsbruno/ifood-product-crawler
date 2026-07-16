import { isDeepStrictEqual } from 'node:util';

import { z } from 'zod';

import { productCrawlAttemptSchema } from './product-crawl-attempt.schema.js';
import { productCrawlOutcomeSchema } from './product-crawl-outcome.schema.js';

export const productCrawlExecutionSchema = z
  .object({
    totalDurationMs: z.number().int().nonnegative(),
    attempts: z.array(productCrawlAttemptSchema).min(1),
    outcome: productCrawlOutcomeSchema,
  })
  .superRefine((execution, context) => {
    const firstAttemptNumber = execution.attempts[0]?.attemptNumber ?? 1;

    execution.attempts.forEach((attempt, index) => {
      if (attempt.attemptNumber !== firstAttemptNumber + index) {
        context.addIssue({
          code: 'custom',
          message: 'Attempt numbers must be sequential.',
          path: ['attempts', index, 'attemptNumber'],
        });
      }

      const isFinalAttempt = index === execution.attempts.length - 1;
      if (!isFinalAttempt && !attempt.retryDecision.retry) {
        context.addIssue({
          code: 'custom',
          message: 'A non-final attempt must allow another retry.',
          path: ['attempts', index, 'retryDecision'],
        });
      }

      if (isFinalAttempt && attempt.retryDecision.retry) {
        context.addIssue({
          code: 'custom',
          message: 'The final attempt must stop retrying.',
          path: ['attempts', index, 'retryDecision'],
        });
      }
    });

    const measuredDuration = execution.attempts.reduce(
      (total, attempt) =>
        total + attempt.durationMs + (attempt.retryDelay?.durationMs ?? 0),
      0,
    );

    if (execution.totalDurationMs !== measuredDuration) {
      context.addIssue({
        code: 'custom',
        message: 'Execution duration must equal attempt and retry-delay durations.',
        path: ['totalDurationMs'],
      });
    }

    const finalAttempt = execution.attempts.at(-1);
    if (
      finalAttempt !== undefined &&
      !isDeepStrictEqual(execution.outcome, finalAttempt.outcome)
    ) {
      context.addIssue({
        code: 'custom',
        message: 'Execution outcome must match the final attempt.',
        path: ['outcome'],
      });
    }
  });

export type ProductCrawlExecution = z.infer<typeof productCrawlExecutionSchema>;
