import { z } from 'zod';

export const itemResponseStates = [
  'not_started',
  'not_expected',
  'received',
  'timed_out',
] as const;

const diagnosticsBaseSchema = z.object({
  requestedUrl: z.url(),
  finalUrl: z.url().nullable(),
  documentStatus: z.number().int().min(100).max(599).nullable(),
  retryAfter: z.string().trim().min(1).nullable(),
});

const receivedItemResponseDiagnosticsSchema = diagnosticsBaseSchema.extend({
  itemResponseState: z.literal('received'),
  itemResponseStatus: z.number().int().min(100).max(599),
});

const missingItemResponseDiagnosticsSchema = diagnosticsBaseSchema.extend({
  itemResponseState: z.enum(['not_started', 'not_expected', 'timed_out']),
  itemResponseStatus: z.null(),
});

export const productCrawlDiagnosticsSchema = z.discriminatedUnion(
  'itemResponseState',
  [receivedItemResponseDiagnosticsSchema, missingItemResponseDiagnosticsSchema],
);

export type ProductCrawlDiagnostics = z.infer<
  typeof productCrawlDiagnosticsSchema
>;
