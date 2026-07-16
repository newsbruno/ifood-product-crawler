import { z } from 'zod';

export const ifoodEmbeddedProductSchema = z.object({
  itemId: z.string().uuid(),
  description: z.string().trim().min(1),
  logoUrl: z.string().trim().min(1).nullable().optional(),
});
