import { describe, expect, it } from 'vitest';

import { IfoodDomSourceExtractor } from '../ifood-dom-source-extractor.js';
import { IfoodEmbeddedProductSourceExtractor } from '../ifood-embedded-product-source-extractor.js';
import { IfoodItemResponseSourceExtractor } from '../ifood-item-response-source-extractor.js';
import { IfoodJsonLdSourceExtractor } from '../ifood-json-ld-source-extractor.js';
import { IfoodMetadataSourceExtractor } from '../ifood-metadata-source-extractor.js';
import { LayeredProductResponseExtractor } from '../layered-product-response-extractor.js';

const itemId = '04264723-a92c-4066-999b-cf7e5b219e92';
const productUrl = `https://www.ifood.com.br/delivery/store/merchant?item=${itemId}`;
const productImageUrl =
  'https://static.ifood-static.com.br/image/upload/t_high/pratos/product.jpeg';

function createExtractor(): LayeredProductResponseExtractor {
  return new LayeredProductResponseExtractor([
    new IfoodItemResponseSourceExtractor(),
    new IfoodJsonLdSourceExtractor(),
    new IfoodEmbeddedProductSourceExtractor(),
    new IfoodMetadataSourceExtractor(),
    new IfoodDomSourceExtractor(),
  ]);
}

describe('LayeredProductResponseExtractor', () => {
  it('keeps higher-confidence API values', () => {
    const extractor = createExtractor();
    const result = extractor.extract({
      productUrl,
      itemResponsePayload: {
        code: '00',
        data: {
          menu: [
            {
              itens: [
                {
                  id: itemId,
                  description: 'API product',
                  logoUrl: 'product.jpeg',
                  unitPrice: 20,
                  promotionalPrice: 15,
                  availability: 'AVAILABLE',
                  enabled: true,
                },
              ],
            },
          ],
        },
      },
      jsonLdPayloads: [],
      embeddedProductPayload: {
        itemId,
        description: 'Embedded product',
        logoUrl: 'embedded.jpeg',
      },
      metadata: { title: 'Metadata product | Store | iFood', imageUrl: null },
      domProduct: {
        title: 'DOM product',
        currentPrice: 'R$ 10,00',
        originalPrice: null,
        imageUrl: null,
      },
    });

    expect(result).toMatchObject({
      title: 'API product',
      normal_price: 'R$ 20,00',
      discount_price: 'R$ 15,00',
    });
  });

  it('combines embedded identity with DOM prices', () => {
    const extractor = createExtractor();
    const result = extractor.extract({
      productUrl,
      itemResponsePayload: null,
      jsonLdPayloads: [],
      embeddedProductPayload: {
        itemId,
        description: 'Embedded product',
        logoUrl: 'product.jpeg',
      },
      metadata: { title: null, imageUrl: null },
      domProduct: {
        title: 'DOM product',
        currentPrice: 'R$ 14,55',
        originalPrice: 'R$ 17,12',
        imageUrl: productImageUrl,
      },
    });

    expect(result).toEqual({
      title: 'Embedded product',
      normal_price: 'R$ 17,12',
      discount_price: 'R$ 14,55',
      product_url: productUrl,
      image_url:
        'https://static.ifood-static.com.br/image/upload/t_high/pratos/product.jpeg',
      status: 'success',
      error_message: null,
    });
  });

  it('combines metadata title with a normal DOM price', () => {
    const extractor = createExtractor();
    const result = extractor.extract({
      productUrl,
      itemResponsePayload: null,
      jsonLdPayloads: [],
      embeddedProductPayload: null,
      metadata: {
        title: 'Metadata product | Example Store | iFood',
        imageUrl: productImageUrl,
      },
      domProduct: {
        title: null,
        currentPrice: 'R$ 9,90',
        originalPrice: null,
        imageUrl: null,
      },
    });

    expect(result).toMatchObject({
      title: 'Metadata product',
      normal_price: 'R$ 9,90',
      discount_price: null,
      image_url: productImageUrl,
    });
  });

  it('extracts a product from JSON-LD when other sources are absent', () => {
    const extractor = createExtractor();
    const result = extractor.extract({
      productUrl,
      itemResponsePayload: null,
      jsonLdPayloads: [
        {
          '@context': 'https://schema.org',
          '@type': 'Product',
          name: 'JSON-LD product',
          image: productImageUrl,
          offers: {
            '@type': 'Offer',
            price: '12.50',
            availability: 'https://schema.org/InStock',
          },
        },
      ],
      embeddedProductPayload: null,
      metadata: { title: null, imageUrl: null },
      domProduct: null,
    });

    expect(result).toMatchObject({
      title: 'JSON-LD product',
      normal_price: 'R$ 12,50',
      discount_price: null,
      image_url: productImageUrl,
    });
  });

  it('finds a Product inside a JSON-LD graph', () => {
    const extractor = createExtractor();
    const result = extractor.extract({
      productUrl,
      itemResponsePayload: null,
      jsonLdPayloads: [
        {
          '@context': 'https://schema.org',
          '@graph': [
            { '@type': 'Organization', name: 'iFood' },
            {
              '@type': 'Product',
              name: 'Graph product',
              offers: { price: 8.9 },
            },
          ],
        },
      ],
      embeddedProductPayload: null,
      metadata: { title: null, imageUrl: null },
      domProduct: null,
    });

    expect(result.title).toBe('Graph product');
    expect(result.normal_price).toBe('R$ 8,90');
  });

  it('ignores JSON-LD that does not describe a product', () => {
    const extractor = createExtractor();

    expect(() =>
      extractor.extract({
        productUrl,
        itemResponsePayload: null,
        jsonLdPayloads: [{ '@type': 'Store', name: 'Example Store' }],
        embeddedProductPayload: null,
        metadata: { title: null, imageUrl: null },
        domProduct: null,
      }),
    ).toThrowError('Product title not found');
  });

  it('rejects sources without a confirmed price', () => {
    const extractor = createExtractor();

    expect(() =>
      extractor.extract({
        productUrl,
        itemResponsePayload: null,
        jsonLdPayloads: [],
        embeddedProductPayload: {
          itemId,
          description: 'Embedded product',
          logoUrl: 'product.jpeg',
        },
        metadata: { title: null, imageUrl: null },
        domProduct: null,
      }),
    ).toThrowError('Product price not found');
  });

  it('classifies an empty item response as unavailable', () => {
    const extractor = createExtractor();

    expect(() =>
      extractor.extract({
        productUrl,
        itemResponsePayload: { code: '00', data: {} },
        jsonLdPayloads: [],
        embeddedProductPayload: null,
        metadata: { title: null, imageUrl: null },
        domProduct: null,
      }),
    ).toThrowError('Product not found in response');
  });
});
