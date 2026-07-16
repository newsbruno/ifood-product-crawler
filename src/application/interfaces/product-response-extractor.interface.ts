import type { SuccessfulProductResult } from '../../domain/product-result.schema.js';
import type { ProductExtractionInput } from '../schemas/product-extraction-input.schema.js';

export interface ProductResponseExtractor {
  extract(input: ProductExtractionInput): SuccessfulProductResult;
}
