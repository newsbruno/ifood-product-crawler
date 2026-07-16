import { z } from 'zod';

import { persistedRunConcurrencySchema } from './persisted-run-concurrency.schema.js';

const createWorkflowInputSchema = z.object({
  mode: z.literal('create'),
  filePath: z.string().trim().min(1),
  concurrency: persistedRunConcurrencySchema,
});

const resumeWorkflowInputSchema = z.object({
  mode: z.literal('resume'),
  runId: z.uuid(),
  staleBefore: z.string().datetime(),
  resumedAt: z.string().datetime(),
  concurrency: persistedRunConcurrencySchema,
});

export const executePersistedCrawlWorkflowInputSchema = z
  .discriminatedUnion('mode', [
    createWorkflowInputSchema,
    resumeWorkflowInputSchema,
  ])
  .superRefine((input, context) => {
    if (
      input.mode === 'resume' &&
      Date.parse(input.resumedAt) < Date.parse(input.staleBefore)
    ) {
      context.addIssue({
        code: 'custom',
        message: 'Resume time cannot precede the stale-job cutoff.',
        path: ['resumedAt'],
      });
    }
  });

export type ExecutePersistedCrawlWorkflowInput = z.infer<
  typeof executePersistedCrawlWorkflowInputSchema
>;
