import { z } from 'zod';

import { crawlErrorCodes } from '../classified-error.schema.js';
import { productCrawlDiagnosticsSchema } from '../product-crawl-diagnostics.schema.js';
import { retryDecisionReasons } from '../retry-decision.schema.js';
import { retryDelaySchema } from '../retry-delay.schema.js';

export const crawlAttemptRecordSchema = z
  .object({
    id: z.uuid(),
    jobId: z.uuid(),
    attemptNumber: z.number().int().positive(),
    startedAt: z.string().datetime(),
    finishedAt: z.string().datetime(),
    durationMs: z.number().int().nonnegative(),
    retryDelay: retryDelaySchema.nullable(),
    diagnostics: productCrawlDiagnosticsSchema,
    outcomeKind: z.enum(['success', 'failure']),
    errorCode: z.enum(crawlErrorCodes).nullable(),
    errorMessage: z.string().trim().min(1).nullable(),
    retryDecisionReason: z.enum(retryDecisionReasons),
    createdAt: z.string().datetime(),
  })
  .superRefine((attempt, context) => {
    const hasCompleteError =
      attempt.errorCode !== null && attempt.errorMessage !== null;
    const hasAnyError =
      attempt.errorCode !== null || attempt.errorMessage !== null;

    if (attempt.outcomeKind === 'success') {
      if (hasAnyError || attempt.retryDecisionReason !== 'SUCCESS') {
        context.addIssue({
          code: 'custom',
          message: 'Successful attempts must stop without an error.',
          path: ['outcomeKind'],
        });
      }
    } else if (
      !hasCompleteError ||
      attempt.retryDecisionReason === 'SUCCESS'
    ) {
      context.addIssue({
        code: 'custom',
        message: 'Failed attempts require an error and failure decision.',
        path: ['outcomeKind'],
      });
    }

    const retries = attempt.retryDecisionReason === 'RETRY_ALLOWED';
    if (retries !== (attempt.retryDelay !== null)) {
      context.addIssue({
        code: 'custom',
        message: 'Retry delay must match the retry decision.',
        path: ['retryDelay'],
      });
    }
  });

export type CrawlAttemptRecord = z.infer<typeof crawlAttemptRecordSchema>;
