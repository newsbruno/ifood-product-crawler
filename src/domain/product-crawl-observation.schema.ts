import { z } from 'zod';

import { productCrawlDiagnosticsSchema } from './product-crawl-diagnostics.schema.js';
import { productCrawlOutcomeSchema } from './product-crawl-outcome.schema.js';

export const productCrawlObservationSchema = z.object({
  diagnostics: productCrawlDiagnosticsSchema,
  outcome: productCrawlOutcomeSchema,
});

export type ProductCrawlObservation = z.infer<
  typeof productCrawlObservationSchema
>;
