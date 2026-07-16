import { z } from 'zod';

export const crawlErrorCodes = [
  'INVALID_URL',
  'NOT_FOUND',
  'UNAVAILABLE',
  'BLOCKED',
  'TIMEOUT',
  'RATE_LIMITED',
  'NETWORK',
  'SERVER_ERROR',
  'PARSE_ERROR',
] as const;

export const classifiedErrorSchema = z
  .object({
    code: z.enum(crawlErrorCodes),
    retryable: z.boolean(),
    message: z.string().trim().min(1),
    httpStatus: z.number().int().min(100).max(599).optional(),
    retryAfter: z.string().trim().min(1).optional(),
  })
  .strict();

export type CrawlErrorCode = (typeof crawlErrorCodes)[number];
export type ClassifiedError = z.infer<typeof classifiedErrorSchema>;
