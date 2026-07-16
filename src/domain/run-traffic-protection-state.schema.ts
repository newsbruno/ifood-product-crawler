import { z } from 'zod';

export const runTrafficProtectionStateSchema = z.object({
  protectionSignals: z.number().int().nonnegative(),
  observationsInWindow: z.number().int().nonnegative(),
  pauseCount: z.number().int().nonnegative(),
  totalPauseMs: z.number().int().nonnegative(),
  pauseUntilEpochMs: z.number().int().nonnegative().nullable(),
});

export type RunTrafficProtectionState = z.infer<
  typeof runTrafficProtectionStateSchema
>;
