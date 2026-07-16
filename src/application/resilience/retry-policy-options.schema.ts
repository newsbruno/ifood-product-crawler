import { z } from 'zod';

import { crawlErrorCodes } from '../../domain/classified-error.schema.js';

export const retryPolicyOptionsSchema = z
  .object({
    maxAttempts: z.number().int().min(1).max(5),
    retryableErrorCodes: z.array(z.enum(crawlErrorCodes)),
  })
  .superRefine((options, context) => {
    if (
      new Set(options.retryableErrorCodes).size !==
      options.retryableErrorCodes.length
    ) {
      context.addIssue({
        code: 'custom',
        message: 'Retryable error codes must be unique.',
        path: ['retryableErrorCodes'],
      });
    }
  });

export type RetryPolicyOptions = z.infer<typeof retryPolicyOptionsSchema>;

export const defaultRetryPolicyOptions = retryPolicyOptionsSchema.parse({
  maxAttempts: 3,
  retryableErrorCodes: [
    'BLOCKED',
    'TIMEOUT',
    'RATE_LIMITED',
    'NETWORK',
    'SERVER_ERROR',
  ],
});
