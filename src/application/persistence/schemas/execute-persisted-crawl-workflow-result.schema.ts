import { z } from 'zod';

import { executePersistedCrawlRunResultSchema } from './execute-persisted-crawl-run-result.schema.js';
import { preparePersistedCrawlRunResultSchema } from './prepare-persisted-crawl-run-result.schema.js';
import { resumeCrawlRunResultSchema } from './resume-crawl-run-result.schema.js';

const createdWorkflowResultSchema = z.object({
  mode: z.literal('create'),
  preparation: preparePersistedCrawlRunResultSchema,
  execution: executePersistedCrawlRunResultSchema,
});

const resumedWorkflowResultSchema = z.object({
  mode: z.literal('resume'),
  recovery: resumeCrawlRunResultSchema,
  execution: executePersistedCrawlRunResultSchema,
});

export const executePersistedCrawlWorkflowResultSchema = z.discriminatedUnion(
  'mode',
  [createdWorkflowResultSchema, resumedWorkflowResultSchema],
);

export type ExecutePersistedCrawlWorkflowResult = z.infer<
  typeof executePersistedCrawlWorkflowResultSchema
>;
