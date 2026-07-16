import { z } from 'zod';

import { crawlErrorCodes } from '../../../domain/classified-error.schema.js';
import { persistedJobStatusSchema } from '../../../domain/persistence/job-status.schema.js';
import { runStatusSchema } from '../../../domain/persistence/run-status.schema.js';

const runEventSchema = z.object({
  run_id: z.uuid(),
  occurred_at: z.string().datetime(),
});

const runStartedEventSchema = runEventSchema.extend({
  event: z.literal('run_started'),
  total_input: z.number().int().nonnegative(),
  total_unique: z.number().int().nonnegative(),
  concurrency: z.number().int().positive(),
});

const jobStartedEventSchema = runEventSchema.extend({
  event: z.literal('job_started'),
  job_id: z.uuid(),
  row_number: z.number().int().positive(),
  url: z.url(),
  attempt: z.number().int().positive(),
  worker: z.number().int().positive(),
});

const attemptFinishedEventSchema = runEventSchema.extend({
  event: z.literal('attempt_finished'),
  job_id: z.uuid(),
  attempt: z.number().int().positive(),
  outcome: z.enum(['success', 'failure']),
  error_code: z.enum(crawlErrorCodes).nullable(),
  document_status: z.number().int().min(100).max(599).nullable(),
  item_response_status: z.number().int().min(100).max(599).nullable(),
  duration_ms: z.number().int().nonnegative(),
  retry: z.boolean(),
  retry_delay_ms: z.number().int().positive().nullable(),
});

const jobFinishedEventSchema = runEventSchema.extend({
  event: z.literal('job_finished'),
  job_id: z.uuid(),
  row_number: z.number().int().positive(),
  status: persistedJobStatusSchema,
  attempts: z.number().int().nonnegative(),
  duration_ms: z.number().int().nonnegative(),
  error_code: z.enum(crawlErrorCodes).nullable(),
});

const runProgressEventSchema = runEventSchema.extend({
  event: z.literal('run_progress'),
  total_input: z.number().int().nonnegative(),
  processed: z.number().int().nonnegative(),
  successes: z.number().int().nonnegative(),
  failures: z.number().int().nonnegative(),
  remaining: z.number().int().nonnegative(),
  success_rate: z.number().min(0).max(100),
});

const runFinishedEventSchema = runEventSchema.extend({
  event: z.literal('run_finished'),
  status: runStatusSchema,
  total_input: z.number().int().nonnegative(),
  processed: z.number().int().nonnegative(),
  successes: z.number().int().nonnegative(),
  failures: z.number().int().nonnegative(),
  success_rate: z.number().min(0).max(100),
  elapsed_ms: z.number().int().nonnegative(),
});

const runExportedEventSchema = runEventSchema.extend({
  event: z.literal('run_exported'),
  products_json_path: z.string().trim().min(1),
  products_csv_path: z.string().trim().min(1),
  summary_json_path: z.string().trim().min(1),
  summary_text_path: z.string().trim().min(1),
});

export const persistedCrawlEventSchema = z.discriminatedUnion('event', [
  runStartedEventSchema,
  jobStartedEventSchema,
  attemptFinishedEventSchema,
  jobFinishedEventSchema,
  runProgressEventSchema,
  runFinishedEventSchema,
  runExportedEventSchema,
]);

export type PersistedCrawlEvent = z.infer<typeof persistedCrawlEventSchema>;
