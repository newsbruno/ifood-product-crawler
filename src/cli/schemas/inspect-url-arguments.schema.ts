import { z } from 'zod';

import { browserNameSchema } from '../../infrastructure/playwright/browser-name.schema.js';

export const inspectUrlArgumentsSchema = z.object({
  url: z.url(),
  label: z.string().regex(/^[a-z0-9-]+$/i),
  browserName: browserNameSchema,
});
