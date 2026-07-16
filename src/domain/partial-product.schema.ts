import { z } from 'zod';

export const rawPriceSchema = z.union([z.string().trim().min(1), z.number().nonnegative()]);

export const partialProductSchema = z.object({
  title: z.string().trim().min(1).nullable().optional(),
  normalPrice: rawPriceSchema.nullable().optional(),
  discountPrice: rawPriceSchema.nullable().optional(),
  imageUrl: z.url().nullable().optional(),
  availability: z.string().trim().min(1).nullable().optional(),
  enabled: z.boolean().nullable().optional(),
});

export type RawPrice = z.infer<typeof rawPriceSchema>;
export type PartialProduct = z.infer<typeof partialProductSchema>;
