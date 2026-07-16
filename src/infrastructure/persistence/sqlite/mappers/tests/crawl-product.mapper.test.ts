import { describe, expect, it } from 'vitest';

import { CrawlProductMapper } from '../crawl-product.mapper.js';

describe('CrawlProductMapper', () => {
  it('maps a successful product row into the validated result shape', () => {
    expect(
      new CrawlProductMapper().toDomain({
        job_id: '22222222-2222-4222-8222-222222222222',
        title: 'Example product',
        normal_price: 'R$ 10,00',
        discount_price: null,
        product_url: 'https://example.com/product?item=1',
        image_url: null,
        status: 'success',
        error_message: null,
        created_at: '2026-07-13T12:01:06.000Z',
        updated_at: '2026-07-13T12:01:06.000Z',
      }),
    ).toMatchObject({
      jobId: '22222222-2222-4222-8222-222222222222',
      result: {
        title: 'Example product',
        status: 'success',
        error_message: null,
      },
    });
  });
});
