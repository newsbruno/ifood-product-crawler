import { isDeepStrictEqual } from 'node:util';

import { z } from 'zod';

import { productCrawlAttemptSchema } from './product-crawl-attempt.schema.js';
import { productCrawlOutcomeSchema } from './product-crawl-outcome.schema.js';

const batchCrawlRecordSchema = z
  .object({
    rowNumber: z.number().int().positive(),
    rawValue: z.string().min(1),
    normalizedUrl: z.url().nullable(),
    duplicateOfRowNumber: z.number().int().positive().nullable(),
    durationMs: z.number().int().nonnegative(),
    attempts: z.array(productCrawlAttemptSchema),
    outcome: productCrawlOutcomeSchema,
  })
  .superRefine((record, context) => {
    const measuredDuration = record.attempts.reduce(
      (total, attempt) =>
        total + attempt.durationMs + (attempt.retryDelay?.durationMs ?? 0),
      0,
    );

    if (record.durationMs !== measuredDuration) {
      context.addIssue({
        code: 'custom',
        message: 'Record duration must equal attempt and retry-delay durations.',
        path: ['durationMs'],
      });
    }

    if (record.normalizedUrl === null && record.attempts.length !== 0) {
      context.addIssue({
        code: 'custom',
        message: 'Invalid input cannot contain crawl attempts.',
        path: ['attempts'],
      });
    }

    if (record.normalizedUrl !== null && record.attempts.length === 0) {
      context.addIssue({
        code: 'custom',
        message: 'Valid input must contain a crawl attempt.',
        path: ['attempts'],
      });
    }

    const finalAttempt = record.attempts.at(-1);
    if (
      finalAttempt !== undefined &&
      !isDeepStrictEqual(record.outcome, finalAttempt.outcome)
    ) {
      context.addIssue({
        code: 'custom',
        message: 'Record outcome must match the final attempt.',
        path: ['outcome'],
      });
    }
  });

export const batchCrawlReportSchema = z
  .object({
    sourceFile: z.string().trim().min(1),
    requestedLimit: z.number().int().positive(),
    selectedRows: z.number().int().nonnegative(),
    navigationTasks: z.number().int().nonnegative(),
    processedRows: z.number().int().nonnegative(),
    successes: z.number().int().nonnegative(),
    unavailable: z.number().int().nonnegative(),
    blocked: z.number().int().nonnegative(),
    failures: z.number().int().nonnegative(),
    successRate: z.number().min(0).max(100),
    elapsedMs: z.number().int().nonnegative(),
    records: z.array(batchCrawlRecordSchema),
  })
  .superRefine((report, context) => {
    if (report.selectedRows !== report.records.length) {
      context.addIssue({
        code: 'custom',
        message: 'Selected row total is inconsistent.',
        path: ['selectedRows'],
      });
    }

    if (report.processedRows !== report.successes + report.failures) {
      context.addIssue({
        code: 'custom',
        message: 'Processed row total is inconsistent.',
        path: ['processedRows'],
      });
    }

    if (report.unavailable + report.blocked > report.failures) {
      context.addIssue({
        code: 'custom',
        message: 'Failure breakdown is inconsistent.',
        path: ['failures'],
      });
    }
  });

export type BatchCrawlRecord = z.infer<typeof batchCrawlRecordSchema>;
export type BatchCrawlReport = z.infer<typeof batchCrawlReportSchema>;
