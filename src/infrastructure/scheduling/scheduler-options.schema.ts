import { z } from 'zod';

export const schedulerOptionsSchema = z.object({
  concurrency: z.number().int().positive().max(10),
});

export const rateLimiterOptionsSchema = z.object({
  maxStarts: z.number().int().positive().max(100),
  intervalMs: z.number().int().positive().max(60_000),
});

export type SchedulerOptions = z.infer<typeof schedulerOptionsSchema>;
export type RateLimiterOptions = z.infer<typeof rateLimiterOptionsSchema>;
