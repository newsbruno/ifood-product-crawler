import { z } from 'zod';

const pageMetadataSchema = z.object({
  title: z.string().trim().min(1).nullable(),
  imageUrl: z.url().nullable(),
});

const itemResponseSchema = z.object({
  status: z.number().int().min(100).max(599),
  contentType: z.string().nullable(),
  retryAfter: z.string().trim().min(1).nullable(),
  payload: z.unknown().nullable(),
});

const domProductSchema = z.object({
  title: z.string().trim().min(1).nullable(),
  currentPrice: z.string().trim().min(1).nullable(),
  originalPrice: z.string().trim().min(1).nullable(),
  imageUrl: z.url().nullable(),
});

export const productPageSnapshotSchema = z
  .object({
    requestedUrl: z.url(),
    finalUrl: z.url(),
    documentStatus: z.number().int().min(100).max(599).nullable(),
    documentRetryAfter: z.string().trim().min(1).nullable(),
    metadata: pageMetadataSchema,
    jsonLdPayloads: z.array(z.unknown()),
    embeddedProduct: z.unknown().nullable(),
    domProduct: domProductSchema.nullable(),
    challengeDetected: z.boolean(),
    itemResponseState: z.enum(['not_expected', 'received', 'timed_out']),
    itemResponse: itemResponseSchema.nullable(),
  })
  .superRefine((snapshot, context) => {
    if (snapshot.itemResponseState === 'received' && snapshot.itemResponse === null) {
      context.addIssue({
        code: 'custom',
        message: 'A received item response must contain response data.',
        path: ['itemResponse'],
      });
    }

    if (snapshot.itemResponseState !== 'received' && snapshot.itemResponse !== null) {
      context.addIssue({
        code: 'custom',
        message: 'Only a received item response may contain response data.',
        path: ['itemResponse'],
      });
    }
  });

export type ProductPageSnapshot = z.infer<typeof productPageSnapshotSchema>;
