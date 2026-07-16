import type { PartialProduct } from '../../domain/partial-product.schema.js';
import type { ProductExtractionInput } from '../schemas/product-extraction-input.schema.js';

export interface ProductSourceExtractor {
  extract(input: ProductExtractionInput): PartialProduct | null;
}
