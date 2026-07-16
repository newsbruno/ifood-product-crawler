import { z } from 'zod';

export const runStatuses = [
  'running',
  'completed',
  'interrupted',
  'failed',
] as const;

export const runStatusSchema = z.enum(runStatuses);

export type RunStatus = z.infer<typeof runStatusSchema>;
