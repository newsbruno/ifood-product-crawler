import { describe, expect, it } from 'vitest';

import { classifiedErrorSchema } from '../classified-error.schema.js';

describe('classifiedErrorSchema', () => {
  it('accepts a retryable HTTP error', () => {
    const result = classifiedErrorSchema.safeParse({
      code: 'RATE_LIMITED',
      retryable: true,
      message: 'The server limited the request rate.',
      httpStatus: 429,
      retryAfter: '5',
    });

    expect(result.success).toBe(true);
  });

  it('accepts an error without an HTTP status', () => {
    const result = classifiedErrorSchema.safeParse({
      code: 'NETWORK',
      retryable: true,
      message: 'The network request failed.',
    });

    expect(result.success).toBe(true);
  });

  it('rejects an unknown error code', () => {
    const result = classifiedErrorSchema.safeParse({
      code: 'UNKNOWN',
      retryable: false,
      message: 'Unknown error.',
    });

    expect(result.success).toBe(false);
  });

  it('rejects an invalid HTTP status', () => {
    const result = classifiedErrorSchema.safeParse({
      code: 'SERVER_ERROR',
      retryable: true,
      message: 'Invalid status.',
      httpStatus: 999,
    });

    expect(result.success).toBe(false);
  });
});
