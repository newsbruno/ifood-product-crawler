import { z } from 'zod';

export const persistedJobStatuses = [
  'pending',
  'processing',
  'success',
  'failed_retryable',
  'failed_permanent',
] as const;

export const persistedJobStatusSchema = z.enum(persistedJobStatuses);

export type PersistedJobStatus = z.infer<typeof persistedJobStatusSchema>;
