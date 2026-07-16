import { describe, expect, it } from 'vitest';

import { productPageSnapshotSchema } from '../../../../application/schemas/product-page-snapshot.schema.js';
import { IfoodProductPageErrorClassifier } from '../../../ifood/ifood-product-page-error-classifier.js';
import { IfoodFailureEvidenceSelector } from '../ifood-failure-evidence.selector.js';

function createSnapshot(overrides: Record<string, unknown> = {}) {
  return productPageSnapshotSchema.parse({
    requestedUrl: 'https://www.ifood.com.br/product?item=1',
    finalUrl: 'https://www.ifood.com.br/product?item=1',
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
      payload: { id: '1' },
    },
    ...overrides,
  });
}

describe('IfoodFailureEvidenceSelector', () => {
  const selector = new IfoodFailureEvidenceSelector(
    new IfoodProductPageErrorClassifier(),
  );

  it('selects classified blocking pages', () => {
    expect(selector.select(createSnapshot({ challengeDetected: true }))).toBe(
      'BLOCKED',
    );
  });

  it('selects sparse pages for parse evidence', () => {
    expect(
      selector.select(
        createSnapshot({
          metadata: { title: null, imageUrl: null },
          itemResponseState: 'not_expected',
          itemResponse: null,
        }),
      ),
    ).toBe('PARSE_ERROR');
  });

  it('skips pages with usable product candidates', () => {
    expect(selector.select(createSnapshot())).toBeNull();
  });
});
