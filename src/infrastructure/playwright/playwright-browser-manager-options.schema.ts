import { z } from 'zod';

export const playwrightBrowserManagerOptionsSchema = z.object({
  contextShutdownTimeoutMs: z.number().int().positive(),
  gracefulShutdownTimeoutMs: z.number().int().positive(),
  headless: z.boolean().default(true),
});

export type PlaywrightBrowserManagerOptions = z.infer<
  typeof playwrightBrowserManagerOptionsSchema
>;

export type PlaywrightBrowserManagerOptionsInput = z.input<
  typeof playwrightBrowserManagerOptionsSchema
>;

export const defaultPlaywrightBrowserManagerOptions =
  playwrightBrowserManagerOptionsSchema.parse({
    contextShutdownTimeoutMs: 5_000,
    gracefulShutdownTimeoutMs: 5_000,
  });
