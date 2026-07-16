import { z } from 'zod';

const textSchema = z.string().trim().min(1);
const nullableTextSchema = textSchema.nullable();
const nullableUrlSchema = z.url().nullable();

const priceAndImageFieldsSchema = z.object({
  normal_price: nullableTextSchema,
  discount_price: nullableTextSchema,
  image_url: nullableUrlSchema,
});

export const successfulProductResultSchema = priceAndImageFieldsSchema
  .extend({
    title: textSchema,
    product_url: z.url(),
    status: z.literal('success'),
    error_message: z.null(),
  })
  .refine(
    (result) => result.normal_price !== null || result.discount_price !== null,
    {
      message: 'A successful product requires at least one price.',
      path: ['normal_price'],
    },
  );

export const unavailableProductResultSchema = priceAndImageFieldsSchema.extend({
  title: nullableTextSchema,
  product_url: textSchema,
  status: z.literal('unavailable'),
  error_message: textSchema,
});

export const failedProductResultSchema = priceAndImageFieldsSchema.extend({
  title: nullableTextSchema,
  product_url: textSchema,
  status: z.literal('error'),
  error_message: textSchema,
});

export const nonSuccessProductResultSchema = z.discriminatedUnion('status', [
  unavailableProductResultSchema,
  failedProductResultSchema,
]);

export const productResultSchema = z.discriminatedUnion('status', [
  successfulProductResultSchema,
  unavailableProductResultSchema,
  failedProductResultSchema,
]);

export type SuccessfulProductResult = z.infer<typeof successfulProductResultSchema>;
export type UnavailableProductResult = z.infer<typeof unavailableProductResultSchema>;
export type FailedProductResult = z.infer<typeof failedProductResultSchema>;
export type NonSuccessProductResult = z.infer<typeof nonSuccessProductResultSchema>;
export type ProductResult = z.infer<typeof productResultSchema>;
