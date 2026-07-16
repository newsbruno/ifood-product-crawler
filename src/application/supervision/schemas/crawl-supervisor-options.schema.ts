import { z } from 'zod';

export const crawlSupervisorOptionsSchema = z.object({
  cooldownMs: z.number().int().positive().max(86_400_000),
  maxCycles: z.number().int().min(0).max(1000),
  budgetMs: z.number().int().positive().max(604_800_000).nullable().default(null),
});

export type CrawlSupervisorOptions = z.infer<
  typeof crawlSupervisorOptionsSchema
>;
