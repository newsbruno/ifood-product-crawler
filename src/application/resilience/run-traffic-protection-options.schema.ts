import { z } from 'zod';

export const runTrafficProtectionOptionsSchema = z.object({
  observationWindowSize: z.number().int().min(3).max(100),
  signalThreshold: z.number().int().min(2).max(100),
  baseCooldownMs: z.number().int().positive().max(300_000),
  maximumCooldownMs: z.number().int().positive().max(900_000),
  sustainedBlockWindowSize: z.number().int().min(3).max(500).default(30),
  sustainedBlockThreshold: z.number().int().min(2).max(500).default(20),
}).superRefine((options, context) => {
  if (options.signalThreshold > options.observationWindowSize) {
    context.addIssue({
      code: 'custom',
      message: 'Signal threshold cannot exceed the observation window',
      path: ['signalThreshold'],
    });
  }
  if (options.maximumCooldownMs < options.baseCooldownMs) {
    context.addIssue({
      code: 'custom',
      message: 'Maximum cooldown cannot be shorter than the base cooldown',
      path: ['maximumCooldownMs'],
    });
  }
  if (options.sustainedBlockThreshold > options.sustainedBlockWindowSize) {
    context.addIssue({
      code: 'custom',
      message: 'Sustained block threshold cannot exceed its observation window',
      path: ['sustainedBlockThreshold'],
    });
  }
});

export type RunTrafficProtectionOptions = z.infer<
  typeof runTrafficProtectionOptionsSchema
>;

export type RunTrafficProtectionOptionsInput = z.input<
  typeof runTrafficProtectionOptionsSchema
>;

export const defaultRunTrafficProtectionOptions =
  runTrafficProtectionOptionsSchema.parse({
    observationWindowSize: 10,
    signalThreshold: 3,
    baseCooldownMs: 60_000,
    maximumCooldownMs: 300_000,
  });
