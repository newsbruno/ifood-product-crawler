import { z } from 'zod';

export const browserNameSchema = z.enum(['firefox', 'chromium']);

export type BrowserName = z.infer<typeof browserNameSchema>;
