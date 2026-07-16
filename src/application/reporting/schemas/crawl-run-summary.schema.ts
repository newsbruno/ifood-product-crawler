import { z } from 'zod';

import { runStatusSchema } from '../../../domain/persistence/run-status.schema.js';

const countRecordSchema = z.record(
  z.string().trim().min(1),
  z.number().int().nonnegative(),
);

export const crawlRunSummarySchema = z
  .object({
    run_id: z.uuid(),
    input_file: z.string().trim().min(1),
    status: runStatusSchema,
    started_at: z.string().datetime(),
    finished_at: z.string().datetime(),
    total_input: z.number().int().nonnegative(),
    total_unique: z.number().int().nonnegative(),
    processed: z.number().int().nonnegative(),
    successes: z.number().int().nonnegative(),
    failures: z.number().int().nonnegative(),
    unavailable_count: z.number().int().nonnegative(),
    invalid_url_count: z.number().int().nonnegative(),
    blocked_unresolved_count: z.number().int().nonnegative(),
    resolved_count: z.number().int().nonnegative(),
    success_rate: z.number().min(0).max(100),
    resolution_rate: z.number().min(0).max(100),
    extraction_rate: z.number().min(0).max(100),
    block_rate: z.number().min(0).max(100),
    total_attempts: z.number().int().nonnegative(),
    retry_count: z.number().int().nonnegative(),
    elapsed_ms: z.number().int().nonnegative(),
    average_job_duration_ms: z.number().nonnegative(),
    median_job_duration_ms: z.number().nonnegative(),
    p95_job_duration_ms: z.number().nonnegative(),
    throughput_urls_per_minute: z.number().nonnegative(),
    job_status_counts: countRecordSchema,
    failures_by_error_code: countRecordSchema,
    failures_by_http_status: countRecordSchema,
  })
  .superRefine((summary, context) => {
    if (summary.processed !== summary.successes + summary.failures) {
      context.addIssue({
        code: 'custom',
        message: 'Processed count must equal successes plus failures.',
        path: ['processed'],
      });
    }
    if (summary.status === 'completed' && summary.processed !== summary.total_input) {
      context.addIssue({
        code: 'custom',
        message: 'A completed run must account for every input row.',
        path: ['processed'],
      });
    }
    const expectedRate =
      summary.processed === 0
        ? 0
        : (summary.successes / summary.processed) * 100;
    if (Math.abs(summary.success_rate - expectedRate) > Number.EPSILON * 100) {
      context.addIssue({
        code: 'custom',
        message: 'Success rate does not match the processed totals.',
        path: ['success_rate'],
      });
    }
    if (summary.retry_count > summary.total_attempts) {
      context.addIssue({
        code: 'custom',
        message: 'Retry count cannot exceed total attempts.',
        path: ['retry_count'],
      });
    }
  });

export type CrawlRunSummary = z.infer<typeof crawlRunSummarySchema>;
