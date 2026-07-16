import { z } from 'zod';

export const ifoodItemSchema = z.object({
  id: z.string().uuid(),
  description: z.string().trim().min(1),
  logoUrl: z.string().trim().min(1).nullable().optional(),
  unitPrice: z.number().nonnegative(),
  promotionalPrice: z.number().nonnegative().nullable().optional(),
  availability: z.string().trim().min(1),
  enabled: z.boolean(),
});

export const ifoodItemResponseSchema = z.object({
  code: z.string(),
  data: z.object({
    menu: z.array(
      z.object({
        itens: z.array(ifoodItemSchema),
      }),
    ).default([]),
  }),
});

export type IfoodItem = z.infer<typeof ifoodItemSchema>;
