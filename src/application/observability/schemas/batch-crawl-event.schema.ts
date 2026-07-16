import { z } from 'zod';

const batchStartedEventSchema = z.object({
  event: z.literal('batch_started'),
  sourceFile: z.string().trim().min(1),
  selectedRows: z.number().int().nonnegative(),
  navigationTasks: z.number().int().nonnegative(),
});

const batchTaskStartedEventSchema = z.object({
  event: z.literal('batch_task_started'),
  navigationTasks: z.number().int().nonnegative(),
  processedTasks: z.number().int().nonnegative(),
  activeTasks: z.number().int().positive(),
  successes: z.number().int().nonnegative(),
  unavailable: z.number().int().nonnegative(),
  blocked: z.number().int().nonnegative(),
  failures: z.number().int().nonnegative(),
  remaining: z.number().int().nonnegative(),
});

const batchProgressEventSchema = z.object({
  event: z.literal('batch_progress'),
  navigationTasks: z.number().int().nonnegative(),
  processedTasks: z.number().int().nonnegative(),
  activeTasks: z.number().int().nonnegative(),
  successes: z.number().int().nonnegative(),
  unavailable: z.number().int().nonnegative(),
  blocked: z.number().int().nonnegative(),
  failures: z.number().int().nonnegative(),
  remaining: z.number().int().nonnegative(),
});

const batchFinishedEventSchema = z.object({
  event: z.literal('batch_finished'),
  processedRows: z.number().int().nonnegative(),
  successes: z.number().int().nonnegative(),
  unavailable: z.number().int().nonnegative(),
  blocked: z.number().int().nonnegative(),
  failures: z.number().int().nonnegative(),
  successRate: z.number().min(0).max(100),
  elapsedMs: z.number().int().nonnegative(),
});

export const batchCrawlEventSchema = z.discriminatedUnion('event', [
  batchStartedEventSchema,
  batchTaskStartedEventSchema,
  batchProgressEventSchema,
  batchFinishedEventSchema,
]);

export type BatchCrawlEvent = z.infer<typeof batchCrawlEventSchema>;
