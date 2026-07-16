import { z } from 'zod';

import { crawlErrorCodes } from '../../../../domain/classified-error.schema.js';
import { itemResponseStates } from '../../../../domain/product-crawl-diagnostics.schema.js';
import { retryDecisionReasons } from '../../../../domain/retry-decision.schema.js';
import { retryDelaySources } from '../../../../domain/retry-delay.schema.js';

export const crawlAttemptRowSchema = z
  .object({
    id: z.string().trim().min(1),
    job_id: z.string().trim().min(1),
    attempt_number: z.number().int().positive(),
    started_at: z.string().datetime(),
    finished_at: z.string().datetime(),
    duration_ms: z.number().int().nonnegative(),
    retry_delay_ms: z.number().int().positive().nullable(),
    retry_delay_source: z.enum(retryDelaySources).nullable(),
    requested_url: z.url(),
    final_url: z.url().nullable(),
    document_status: z.number().int().min(100).max(599).nullable(),
    item_response_status: z.number().int().min(100).max(599).nullable(),
    item_response_state: z.enum(itemResponseStates),
    retry_after: z.string().trim().min(1).nullable(),
    outcome_kind: z.enum(['success', 'failure']),
    error_code: z.enum(crawlErrorCodes).nullable(),
    error_message: z.string().trim().min(1).nullable(),
    retry_decision: z.enum(retryDecisionReasons),
    created_at: z.string().datetime(),
  })
  .refine(
    (row) =>
      (row.retry_delay_ms === null) === (row.retry_delay_source === null),
    {
      message: 'Retry delay value and source must be stored together.',
      path: ['retry_delay_ms'],
    },
  );

export type CrawlAttemptRow = z.infer<typeof crawlAttemptRowSchema>;
