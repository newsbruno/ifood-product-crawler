import { z } from 'zod';

import { browserNameSchema } from '../../infrastructure/playwright/browser-name.schema.js';

export const crawlUrlArgumentsSchema = z.object({
  url: z.url(),
  browserName: browserNameSchema,
});
