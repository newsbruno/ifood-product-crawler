import { z } from 'zod';

export const runProgressRowSchema = z.object({
  successes: z.number().int().nonnegative(),
  failures: z.number().int().nonnegative(),
});

export type RunProgressRow = z.infer<typeof runProgressRowSchema>;
