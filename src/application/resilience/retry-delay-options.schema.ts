import { z } from 'zod';

export const retryDelayOptionsSchema = z
  .object({
    baseDelayMs: z.number().int().positive().max(60_000),
    maximumDelayMs: z.number().int().positive().max(300_000),
    maximumJitterMs: z.number().int().nonnegative().max(60_000),
  })
  .refine((options) => options.baseDelayMs <= options.maximumDelayMs, {
    message: 'Base retry delay cannot exceed the maximum delay.',
    path: ['baseDelayMs'],
  });

export type RetryDelayOptions = z.infer<typeof retryDelayOptionsSchema>;

export const defaultRetryDelayOptions = retryDelayOptionsSchema.parse({
  baseDelayMs: 1_000,
  maximumDelayMs: 30_000,
  maximumJitterMs: 500,
});
