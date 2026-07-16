import { describe, expect, it } from 'vitest';

import { CrawlProductFromUrl } from '../crawl-product-from-url.js';
import { ProductPageLoadError } from '../product-page-load-error.js';
import type { ProductPageGateway } from '../interfaces/product-page-gateway.interface.js';
import type { ProductPageSnapshot } from '../schemas/product-page-snapshot.schema.js';
import { IfoodDomSourceExtractor } from '../../infrastructure/ifood/ifood-dom-source-extractor.js';
import { IfoodEmbeddedProductSourceExtractor } from '../../infrastructure/ifood/ifood-embedded-product-source-extractor.js';
import { IfoodItemResponseSourceExtractor } from '../../infrastructure/ifood/ifood-item-response-source-extractor.js';
import { IfoodJsonLdSourceExtractor } from '../../infrastructure/ifood/ifood-json-ld-source-extractor.js';
import { IfoodMetadataSourceExtractor } from '../../infrastructure/ifood/ifood-metadata-source-extractor.js';
import { IfoodProductPageErrorClassifier } from '../../infrastructure/ifood/ifood-product-page-error-classifier.js';
import { LayeredProductResponseExtractor } from '../../infrastructure/ifood/layered-product-response-extractor.js';

const productUrl =
  'https://www.ifood.com.br/delivery/sao-paulo-sp/store/merchant-id?item=04264723-a92c-4066-999b-cf7e5b219e92';
const productTitle = 'Pastilha Adesiva Sanitária Pinho Harpic 5un Embalagem Econômica';
const imageUrl =
  'https://static.ifood-static.com.br/image/upload/t_high/pratos/820af392-002c-47b1-bfae-d7ef31743c7f/202512201302_ao0vfapehgj.jpeg';

const payload = {
  code: '00',
  data: {
    menu: [
      {
        itens: [
          {
            id: '04264723-a92c-4066-999b-cf7e5b219e92',
            description: productTitle,
            logoUrl: '820af392-002c-47b1-bfae-d7ef31743c7f/202512201302_ao0vfapehgj.jpeg',
            unitPrice: 17.12,
            promotionalPrice: 14.55,
            availability: 'AVAILABLE',
            enabled: true,
          },
        ],
      },
    ],
  },
};

class StubProductPageGateway implements ProductPageGateway {
  constructor(
    private readonly snapshot: ProductPageSnapshot | null,
    private readonly error: ProductPageLoadError | null = null,
  ) {}

  async load(): Promise<ProductPageSnapshot> {
    if (this.error !== null) {
      throw this.error;
    }

    if (this.snapshot === null) {
      throw new Error('Snapshot was not configured');
    }

    return this.snapshot;
  }
}

function createSnapshot(
  changes: Partial<ProductPageSnapshot> = {},
): ProductPageSnapshot {
  return {
    requestedUrl: productUrl,
    finalUrl: productUrl,
    documentStatus: 200,
    documentRetryAfter: null,
    metadata: { title: productTitle, imageUrl },
    jsonLdPayloads: [],
    embeddedProduct: null,
    domProduct: null,
    challengeDetected: false,
    itemResponseState: 'received',
    itemResponse: {
      status: 200,
      contentType: 'application/json',
      retryAfter: null,
      payload,
    },
    ...changes,
  };
}

describe('CrawlProductFromUrl', () => {
  const responseExtractor = new LayeredProductResponseExtractor([
    new IfoodItemResponseSourceExtractor(),
    new IfoodJsonLdSourceExtractor(),
    new IfoodEmbeddedProductSourceExtractor(),
    new IfoodMetadataSourceExtractor(),
    new IfoodDomSourceExtractor(),
  ]);
  const pageErrorClassifier = new IfoodProductPageErrorClassifier();

  it('returns a successful final result', async () => {
    const crawler = new CrawlProductFromUrl(
      new StubProductPageGateway(createSnapshot()),
      responseExtractor,
      pageErrorClassifier,
    );

    const observation = await crawler.execute(productUrl);

    expect(observation.outcome.kind).toBe('success');
    expect(observation.outcome.result.status).toBe('success');
    expect(observation.outcome.result.normal_price).toBe('R$ 17,12');
    expect(observation.diagnostics).toEqual({
      requestedUrl: productUrl,
      finalUrl: productUrl,
      documentStatus: 200,
      itemResponseStatus: 200,
      itemResponseState: 'received',
      retryAfter: null,
    });
  });

  it('classifies a challenge as retryable blocked', async () => {
    const crawler = new CrawlProductFromUrl(
      new StubProductPageGateway(
        createSnapshot({
          challengeDetected: true,
          itemResponse: {
            status: 403,
            contentType: 'text/html',
            retryAfter: null,
            payload: null,
          },
        }),
      ),
      responseExtractor,
      pageErrorClassifier,
    );

    const observation = await crawler.execute(productUrl);

    expect(observation).toMatchObject({
      diagnostics: { itemResponseStatus: 403, itemResponseState: 'received' },
      outcome: {
        kind: 'failure',
        error: { code: 'BLOCKED', retryable: true, httpStatus: 403 },
        result: { status: 'error', error_message: 'Product request blocked' },
      },
    });
  });

  it('classifies a removed product as unavailable instead of error', async () => {
    const unavailablePayload = structuredClone(payload);
    unavailablePayload.data.menu[0]!.itens[0]!.enabled = false;
    const crawler = new CrawlProductFromUrl(
      new StubProductPageGateway(
        createSnapshot({
          itemResponse: {
            status: 200,
            contentType: 'application/json',
            retryAfter: null,
            payload: unavailablePayload,
          },
        }),
      ),
      responseExtractor,
      pageErrorClassifier,
    );

    const observation = await crawler.execute(productUrl);

    expect(observation).toMatchObject({
      outcome: {
        kind: 'failure',
        error: { code: 'UNAVAILABLE', retryable: false },
        result: {
          status: 'unavailable',
          error_message: 'Product unavailable',
          title: null,
        },
      },
    });
  });

  it('retries a home redirect when availability is not confirmed', async () => {
    const crawler = new CrawlProductFromUrl(
      new StubProductPageGateway(
        createSnapshot({
          finalUrl: 'https://www.ifood.com.br/?item=04264723-a92c-4066-999b-cf7e5b219e92',
          metadata: { title: null, imageUrl: null },
          itemResponseState: 'timed_out',
          itemResponse: null,
        }),
      ),
      responseExtractor,
      pageErrorClassifier,
    );

    const observation = await crawler.execute(productUrl);

    expect(observation).toMatchObject({
      diagnostics: {
        finalUrl: 'https://www.ifood.com.br/?item=04264723-a92c-4066-999b-cf7e5b219e92',
        itemResponseState: 'timed_out',
      },
      outcome: {
        kind: 'failure',
        error: { code: 'TIMEOUT', retryable: true },
        result: {
          status: 'error',
          error_message:
            'Product availability could not be confirmed after redirect',
        },
      },
    });
  });

  it('classifies incomplete sources as a permanent parse error', async () => {
    const crawler = new CrawlProductFromUrl(
      new StubProductPageGateway(
        createSnapshot({
          itemResponse: {
            status: 200,
            contentType: 'application/json',
            retryAfter: null,
            payload: {},
          },
        }),
      ),
      responseExtractor,
      pageErrorClassifier,
    );

    const observation = await crawler.execute(productUrl);

    expect(observation).toMatchObject({
      diagnostics: { documentStatus: 200, itemResponseStatus: 200 },
      outcome: {
        kind: 'failure',
        error: { code: 'PARSE_ERROR', retryable: false },
        result: { status: 'error', error_message: 'Product price not found' },
      },
    });
  });

  it('returns a typed page navigation timeout', async () => {
    const crawler = new CrawlProductFromUrl(
      new StubProductPageGateway(
        null,
        new ProductPageLoadError(
          {
            code: 'TIMEOUT',
            retryable: true,
            message: 'Page navigation timed out',
          },
          {
            requestedUrl: productUrl,
            finalUrl: null,
            documentStatus: null,
            itemResponseStatus: null,
            itemResponseState: 'not_started',
            retryAfter: null,
          },
        ),
      ),
      responseExtractor,
      pageErrorClassifier,
    );

    const observation = await crawler.execute(productUrl);

    expect(observation).toMatchObject({
      diagnostics: { finalUrl: null, itemResponseState: 'not_started' },
      outcome: {
        kind: 'failure',
        error: { code: 'TIMEOUT', retryable: true },
        result: {
          product_url: productUrl,
          error_message: 'Page navigation timed out',
        },
      },
    });
  });
});
