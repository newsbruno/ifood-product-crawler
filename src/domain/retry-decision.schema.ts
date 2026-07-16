import { z } from 'zod';

export const retryDecisionReasons = [
  'SUCCESS',
  'NON_RETRYABLE_ERROR',
  'ERROR_CODE_NOT_ALLOWED',
  'ATTEMPT_LIMIT_REACHED',
  'RETRY_ALLOWED',
] as const;

const retryAllowedDecisionSchema = z.object({
  retry: z.literal(true),
  reason: z.literal('RETRY_ALLOWED'),
});

const retryStoppedDecisionSchema = z.object({
  retry: z.literal(false),
  reason: z.enum([
    'SUCCESS',
    'NON_RETRYABLE_ERROR',
    'ERROR_CODE_NOT_ALLOWED',
    'ATTEMPT_LIMIT_REACHED',
  ]),
});

export const retryDecisionSchema = z.discriminatedUnion('retry', [
  retryAllowedDecisionSchema,
  retryStoppedDecisionSchema,
]);

export type RetryDecision = z.infer<typeof retryDecisionSchema>;
