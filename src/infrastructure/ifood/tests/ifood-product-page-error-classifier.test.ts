import { describe, expect, it } from 'vitest';

import type { ProductPageSnapshot } from '../../../application/schemas/product-page-snapshot.schema.js';
import { IfoodProductPageErrorClassifier } from '../ifood-product-page-error-classifier.js';

const productUrl =
  'https://www.ifood.com.br/delivery/sao-paulo-sp/store/merchant-id?item=item-id';

function createSnapshot(
  changes: Partial<ProductPageSnapshot> = {},
): ProductPageSnapshot {
  return {
    requestedUrl: productUrl,
    finalUrl: productUrl,
    documentStatus: 200,
    documentRetryAfter: null,
    metadata: { title: 'Product', imageUrl: null },
    jsonLdPayloads: [],
    embeddedProduct: null,
    domProduct: null,
    challengeDetected: false,
    itemResponseState: 'received',
    itemResponse: {
      status: 200,
      contentType: 'application/json',
      retryAfter: null,
      payload: {},
    },
    ...changes,
  };
}

describe('IfoodProductPageErrorClassifier', () => {
  const classifier = new IfoodProductPageErrorClassifier();

  it('classifies a timed-out item response', () => {
    const error = classifier.classify(
      createSnapshot({ itemResponseState: 'timed_out', itemResponse: null }),
    );

    expect(error).toEqual({
      code: 'TIMEOUT',
      retryable: true,
      message: 'Product response timed out',
    });
  });

  it('does not attach HTTP 200 to a detected page challenge', () => {
    const error = classifier.classify(createSnapshot({ challengeDetected: true }));

    expect(error).toEqual({
      code: 'BLOCKED',
      retryable: true,
      message: 'Product request blocked',
    });
  });

  it('classifies HTTP 408 as timeout', () => {
    const error = classifier.classify(
      createSnapshot({
        itemResponse: {
          status: 408,
          contentType: 'application/json',
          retryAfter: null,
          payload: null,
        },
      }),
    );

    expect(error).toMatchObject({ code: 'TIMEOUT', retryable: true, httpStatus: 408 });
  });

  it('classifies HTTP 429 and preserves Retry-After', () => {
    const error = classifier.classify(
      createSnapshot({
        itemResponse: {
          status: 429,
          contentType: 'application/json',
          retryAfter: '5',
          payload: null,
        },
      }),
    );

    expect(error).toMatchObject({
      code: 'RATE_LIMITED',
      retryable: true,
      httpStatus: 429,
      retryAfter: '5',
    });
  });

  it('uses a document-level 429 instead of an unrelated item status', () => {
    const error = classifier.classify(
      createSnapshot({ documentStatus: 429, documentRetryAfter: '10' }),
    );

    expect(error).toMatchObject({
      code: 'RATE_LIMITED',
      httpStatus: 429,
      retryAfter: '10',
    });
  });

  it('classifies HTTP 404 as not found', () => {
    const error = classifier.classify(
      createSnapshot({
        itemResponse: {
          status: 404,
          contentType: 'application/json',
          retryAfter: null,
          payload: null,
        },
      }),
    );

    expect(error).toMatchObject({ code: 'NOT_FOUND', retryable: false, httpStatus: 404 });
  });

  it.each([500, 502, 503, 504])('classifies HTTP %i as server error', (status) => {
    const error = classifier.classify(
      createSnapshot({
        itemResponse: {
          status,
          contentType: 'application/json',
          retryAfter: null,
          payload: null,
        },
      }),
    );

    expect(error).toMatchObject({ code: 'SERVER_ERROR', retryable: true, httpStatus: status });
  });

  it('retries a home redirect when item availability was not confirmed', () => {
    const error = classifier.classify(
      createSnapshot({
        finalUrl: 'https://www.ifood.com.br/?item=item-id',
        itemResponseState: 'timed_out',
        itemResponse: null,
      }),
    );

    expect(error).toMatchObject({ code: 'TIMEOUT', retryable: true });
  });

  it('classifies a blocked fallback response before redirect handling', () => {
    const error = classifier.classify(
      createSnapshot({
        finalUrl: 'https://www.ifood.com.br/?item=item-id',
        itemResponse: {
          status: 403,
          contentType: 'text/html',
          retryAfter: null,
          payload: null,
        },
      }),
    );

    expect(error).toMatchObject({ code: 'BLOCKED', retryable: true });
  });

  it('allows extraction to classify a confirmed empty item response', () => {
    expect(
      classifier.classify(
        createSnapshot({
          finalUrl: 'https://www.ifood.com.br/?item=item-id',
          itemResponse: {
            status: 200,
            contentType: 'application/json',
            retryAfter: null,
            payload: { code: '00', data: {} },
          },
        }),
      ),
    ).toBeNull();
  });

  it('allows extraction when no page error signal exists', () => {
    expect(classifier.classify(createSnapshot())).toBeNull();
  });
});
