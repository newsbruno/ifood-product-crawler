import { z } from 'zod';

export const resumeCrawlRunInputSchema = z
  .object({
    runId: z.uuid(),
    staleBefore: z.string().datetime(),
    resumedAt: z.string().datetime(),
  })
  .refine(
    (input) => Date.parse(input.resumedAt) >= Date.parse(input.staleBefore),
    {
      message: 'Resume time cannot precede the stale-job cutoff.',
      path: ['resumedAt'],
    },
  );

export type ResumeCrawlRunInput = z.infer<typeof resumeCrawlRunInputSchema>;
