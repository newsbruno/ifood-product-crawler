import { z } from 'zod';

import { urlInputReportSchema } from '../../schemas/url-input-report.schema.js';
import { createCrawlRunResultSchema } from './create-crawl-run-result.schema.js';

export const preparePersistedCrawlRunResultSchema = z.object({
  input: urlInputReportSchema,
  persistence: createCrawlRunResultSchema,
});

export type PreparePersistedCrawlRunResult = z.infer<
  typeof preparePersistedCrawlRunResultSchema
>;
