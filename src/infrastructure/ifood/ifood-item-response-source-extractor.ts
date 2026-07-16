import { ProductExtractionError } from '../../application/product-extraction-error.js';
import type { ProductSourceExtractor } from '../../application/interfaces/product-source-extractor.interface.js';
import type { ProductExtractionInput } from '../../application/schemas/product-extraction-input.schema.js';
import type { PartialProduct } from '../../domain/partial-product.schema.js';
import { IfoodImageUrlResolver } from './ifood-image-url-resolver.js';
import { ifoodItemResponseSchema } from './ifood-item-response.schema.js';

export class IfoodItemResponseSourceExtractor implements ProductSourceExtractor {
  constructor(private readonly imageUrlResolver = new IfoodImageUrlResolver()) {}

  extract(input: ProductExtractionInput): PartialProduct | null {
    if (input.itemResponsePayload === null) {
      return null;
    }

    const response = ifoodItemResponseSchema.safeParse(input.itemResponsePayload);

    if (!response.success) {
      return null;
    }

    const itemId = new URL(input.productUrl).searchParams.get('item');
    const item = response.data.data.menu
      .flatMap((category) => category.itens)
      .find((candidate) => candidate.id === itemId);

    if (item === undefined) {
      throw new ProductExtractionError('UNAVAILABLE', 'Product not found in response');
    }

    if (!item.enabled || item.availability !== 'AVAILABLE') {
      throw new ProductExtractionError('UNAVAILABLE', 'Product unavailable');
    }

    return {
      title: item.description,
      normalPrice: item.unitPrice,
      discountPrice:
        item.promotionalPrice !== null &&
        item.promotionalPrice !== undefined &&
        item.promotionalPrice < item.unitPrice
          ? item.promotionalPrice
          : null,
      imageUrl: this.imageUrlResolver.resolve(item.logoUrl),
      availability: item.availability,
      enabled: item.enabled,
    };
  }
}
