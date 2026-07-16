import { describe, expect, it } from 'vitest';

import { finalizeCrawlJobInputSchema } from '../schemas/finalize-crawl-job-input.schema.js';

const validInput = {
  runId: '11111111-1111-4111-8111-111111111111',
  jobId: '22222222-2222-4222-8222-222222222222',
  attemptId: '66666666-6666-4666-8666-666666666666',
  finalizedAt: '2026-07-13T12:01:06.000Z',
  outcome: {
    kind: 'success' as const,
    result: {
      title: 'Example product',
      normal_price: 'R$ 10,00',
      discount_price: null,
      product_url: 'https://example.com/product?item=1',
      image_url: null,
      status: 'success' as const,
      error_message: null,
    },
  },
};

describe('finalizeCrawlJobInputSchema', () => {
  it('accepts a final validated product outcome', () => {
    expect(finalizeCrawlJobInputSchema.parse(validInput)).toEqual(validInput);
  });

  it('rejects an invalid attempt identifier', () => {
    expect(() =>
      finalizeCrawlJobInputSchema.parse({
        ...validInput,
        attemptId: 'invalid',
      }),
    ).toThrow();
  });
});
