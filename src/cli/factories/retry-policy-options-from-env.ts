import {
  defaultRetryPolicyOptions,
  retryPolicyOptionsSchema,
  type RetryPolicyOptions,
} from '../../application/resilience/retry-policy-options.schema.js';

export function retryPolicyOptionsFromEnv(
  value: string | undefined = process.env.CRAWLER_MAX_ATTEMPTS,
): RetryPolicyOptions {
  if (value === undefined || value.trim() === '') {
    return defaultRetryPolicyOptions;
  }

  const result = retryPolicyOptionsSchema.safeParse({
    ...defaultRetryPolicyOptions,
    maxAttempts: Number.parseInt(value.trim(), 10),
  });

  return result.success ? result.data : defaultRetryPolicyOptions;
}
