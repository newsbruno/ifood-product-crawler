import { z } from 'zod';

import { productResultSchema } from '../../../domain/product-result.schema.js';

export const crawlRunExportRowSchema = z
  .object({
    row_number: z.number().int().positive(),
    source_url: z.string().trim().min(1),
    duplicate_of_row_number: z.number().int().positive().nullable(),
  })
  .and(productResultSchema);

export type CrawlRunExportRow = z.infer<typeof crawlRunExportRowSchema>;
