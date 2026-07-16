import { z } from 'zod';

import { classifiedErrorSchema } from './classified-error.schema.js';
import {
  nonSuccessProductResultSchema,
  successfulProductResultSchema,
} from './product-result.schema.js';

const successfulOutcomeSchema = z.object({
  kind: z.literal('success'),
  result: successfulProductResultSchema,
});

const failedOutcomeSchema = z.object({
  kind: z.literal('failure'),
  result: nonSuccessProductResultSchema,
  error: classifiedErrorSchema,
});

export const productCrawlOutcomeSchema = z.discriminatedUnion('kind', [
  successfulOutcomeSchema,
  failedOutcomeSchema,
]);

export type ProductCrawlOutcome = z.infer<typeof productCrawlOutcomeSchema>;
