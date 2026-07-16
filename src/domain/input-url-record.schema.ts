import { z } from 'zod';

const rowNumberSchema = z.number().int().positive();

const validInputUrlRecordSchema = z.object({
  rowNumber: rowNumberSchema,
  rawValue: z.string().min(1),
  normalizedUrl: z.url(),
  status: z.literal('valid'),
  duplicateOfRowNumber: rowNumberSchema.nullable(),
  errorMessage: z.null(),
});

const invalidInputUrlRecordSchema = z.object({
  rowNumber: rowNumberSchema,
  rawValue: z.string().min(1),
  normalizedUrl: z.null(),
  status: z.literal('invalid'),
  duplicateOfRowNumber: z.null(),
  errorMessage: z.string().trim().min(1),
});

export const inputUrlRecordSchema = z.discriminatedUnion('status', [
  validInputUrlRecordSchema,
  invalidInputUrlRecordSchema,
]);

export type InputUrlRecord = z.infer<typeof inputUrlRecordSchema>;
