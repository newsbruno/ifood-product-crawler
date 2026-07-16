import { z } from 'zod';

export const inputRowRowSchema = z.object({
  run_id: z.string().trim().min(1),
  row_number: z.number().int().positive(),
  raw_url: z.string().trim().min(1),
  normalized_url: z.string().nullable(),
  job_id: z.string().trim().min(1),
  duplicate_of_row_number: z.number().int().positive().nullable(),
  created_at: z.string().datetime(),
});

export type InputRowRow = z.infer<typeof inputRowRowSchema>;
