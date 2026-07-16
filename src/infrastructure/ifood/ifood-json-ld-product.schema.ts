import { z } from 'zod';

const offerSchema = z.object({
  price: z.union([z.string().trim().min(1), z.number().nonnegative()]),
  availability: z.string().trim().min(1).optional(),
});

export const ifoodJsonLdProductSchema = z.object({
  '@type': z.union([z.literal('Product'), z.array(z.string()).refine((types) => types.includes('Product'))]),
  name: z.string().trim().min(1),
  image: z.union([z.url(), z.array(z.url()).min(1)]).optional(),
  offers: z.union([offerSchema, z.array(offerSchema).min(1)]),
});
