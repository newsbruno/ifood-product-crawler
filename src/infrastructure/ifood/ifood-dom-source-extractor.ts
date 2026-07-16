import type { ProductSourceExtractor } from '../../application/interfaces/product-source-extractor.interface.js';
import type { ProductExtractionInput } from '../../application/schemas/product-extraction-input.schema.js';
import type { PartialProduct } from '../../domain/partial-product.schema.js';

export class IfoodDomSourceExtractor implements ProductSourceExtractor {
  extract(input: ProductExtractionInput): PartialProduct | null {
    if (input.domProduct === null) {
      return null;
    }

    const hasDiscount = input.domProduct.originalPrice !== null;

    return {
      title: input.domProduct.title,
      normalPrice: hasDiscount
        ? input.domProduct.originalPrice
        : input.domProduct.currentPrice,
      discountPrice: hasDiscount ? input.domProduct.currentPrice : null,
      imageUrl: input.domProduct.imageUrl,
    };
  }
}
