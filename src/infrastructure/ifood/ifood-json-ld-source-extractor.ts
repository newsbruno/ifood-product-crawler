import type { ProductSourceExtractor } from '../../application/interfaces/product-source-extractor.interface.js';
import type { ProductExtractionInput } from '../../application/schemas/product-extraction-input.schema.js';
import type { PartialProduct } from '../../domain/partial-product.schema.js';
import { ifoodJsonLdProductSchema } from './ifood-json-ld-product.schema.js';

export class IfoodJsonLdSourceExtractor implements ProductSourceExtractor {
  extract(input: ProductExtractionInput): PartialProduct | null {
    for (const payload of input.jsonLdPayloads) {
      for (const candidate of this.flatten(payload)) {
        const product = ifoodJsonLdProductSchema.safeParse(candidate);

        if (!product.success) {
          continue;
        }

        const offer = Array.isArray(product.data.offers)
          ? product.data.offers[0]
          : product.data.offers;
        if (offer === undefined) {
          continue;
        }
        const imageUrl = Array.isArray(product.data.image)
          ? product.data.image[0]
          : product.data.image;

        return {
          title: product.data.name,
          normalPrice: offer.price,
          imageUrl: imageUrl ?? null,
          availability: offer.availability ?? null,
        };
      }
    }

    return null;
  }

  private flatten(payload: unknown): unknown[] {
    if (Array.isArray(payload)) {
      return payload.flatMap((item) => this.flatten(item));
    }

    if (typeof payload !== 'object' || payload === null) {
      return [];
    }

    const graph = '@graph' in payload ? payload['@graph'] : null;
    return graph === null ? [payload] : [payload, ...this.flatten(graph)];
  }
}
