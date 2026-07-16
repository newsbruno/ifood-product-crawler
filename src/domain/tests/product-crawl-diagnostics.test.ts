import { describe, expect, it } from 'vitest';

import { productCrawlDiagnosticsSchema } from '../product-crawl-diagnostics.schema.js';

const productUrl = 'https://example.com/product?item=1';

describe('productCrawlDiagnosticsSchema', () => {
  it('accepts a received item response with its status', () => {
    const result = productCrawlDiagnosticsSchema.safeParse({
      requestedUrl: productUrl,
      finalUrl: productUrl,
      documentStatus: 200,
      itemResponseStatus: 200,
      itemResponseState: 'received',
      retryAfter: null,
    });

    expect(result.success).toBe(true);
  });

  it('accepts a timed-out item response without a status', () => {
    const result = productCrawlDiagnosticsSchema.safeParse({
      requestedUrl: productUrl,
      finalUrl: productUrl,
      documentStatus: 200,
      itemResponseStatus: null,
      itemResponseState: 'timed_out',
      retryAfter: null,
    });

    expect(result.success).toBe(true);
  });

  it('rejects a received item response without a status', () => {
    const result = productCrawlDiagnosticsSchema.safeParse({
      requestedUrl: productUrl,
      finalUrl: productUrl,
      documentStatus: 200,
      itemResponseStatus: null,
      itemResponseState: 'received',
      retryAfter: null,
    });

    expect(result.success).toBe(false);
  });
});
