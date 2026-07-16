import type { ProductSourceExtractor } from '../../application/interfaces/product-source-extractor.interface.js';
import type { ProductExtractionInput } from '../../application/schemas/product-extraction-input.schema.js';
import type { PartialProduct } from '../../domain/partial-product.schema.js';
import { ifoodEmbeddedProductSchema } from './ifood-embedded-product.schema.js';
import { IfoodImageUrlResolver } from './ifood-image-url-resolver.js';

export class IfoodEmbeddedProductSourceExtractor implements ProductSourceExtractor {
  constructor(private readonly imageUrlResolver = new IfoodImageUrlResolver()) {}

  extract(input: ProductExtractionInput): PartialProduct | null {
    const product = ifoodEmbeddedProductSchema.safeParse(input.embeddedProductPayload);

    if (!product.success) {
      return null;
    }

    const itemId = new URL(input.productUrl).searchParams.get('item');
    if (product.data.itemId !== itemId) {
      return null;
    }

    return {
      title: product.data.description,
      imageUrl: this.imageUrlResolver.resolve(product.data.logoUrl),
    };
  }
}
