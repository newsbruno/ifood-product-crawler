import { z } from 'zod';

export const supervisedCrawlCycleOutcomeSchema = z.object({
  status: z.enum(['completed', 'blocked', 'stopped']),
  runId: z.uuid(),
});

export type SupervisedCrawlCycleOutcome = z.infer<
  typeof supervisedCrawlCycleOutcomeSchema
>;
