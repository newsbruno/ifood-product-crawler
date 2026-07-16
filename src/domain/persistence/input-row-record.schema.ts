import { z } from 'zod';

export const inputRowRecordSchema = z.object({
  runId: z.uuid(),
  rowNumber: z.number().int().positive(),
  rawUrl: z.string().trim().min(1),
  normalizedUrl: z.url().nullable(),
  jobId: z.uuid(),
  duplicateOfRowNumber: z.number().int().positive().nullable(),
  createdAt: z.string().datetime(),
});

export type InputRowRecord = z.infer<typeof inputRowRecordSchema>;
