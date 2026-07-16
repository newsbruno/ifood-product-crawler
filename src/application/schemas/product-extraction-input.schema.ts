import { z } from 'zod';

export const productExtractionInputSchema = z.object({
  itemResponsePayload: z.unknown().nullable(),
  jsonLdPayloads: z.array(z.unknown()),
  embeddedProductPayload: z.unknown().nullable(),
  metadata: z.object({
    title: z.string().trim().min(1).nullable(),
    imageUrl: z.url().nullable(),
  }),
  domProduct: z
    .object({
      title: z.string().trim().min(1).nullable(),
      currentPrice: z.string().trim().min(1).nullable(),
      originalPrice: z.string().trim().min(1).nullable(),
      imageUrl: z.url().nullable(),
    })
    .nullable(),
  productUrl: z.url(),
});

export type ProductExtractionInput = z.infer<typeof productExtractionInputSchema>;
