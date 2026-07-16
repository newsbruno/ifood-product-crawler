import { z } from 'zod';

export const retryDelaySources = ['backoff', 'retry_after'] as const;

export const retryDelaySchema = z.object({
  durationMs: z.number().int().positive(),
  source: z.enum(retryDelaySources),
});

export type RetryDelay = z.infer<typeof retryDelaySchema>;
