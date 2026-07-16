import { z } from 'zod';

export const activateRunSignalControllerInputSchema = z.object({
  runId: z.uuid(),
});

export type ActivateRunSignalControllerInput = z.infer<
  typeof activateRunSignalControllerInputSchema
>;
