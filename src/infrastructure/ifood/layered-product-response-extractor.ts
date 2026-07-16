import { ProductExtractionError } from '../../application/product-extraction-error.js';
import type { ProductResponseExtractor } from '../../application/interfaces/product-response-extractor.interface.js';
import type { ProductSourceExtractor } from '../../application/interfaces/product-source-extractor.interface.js';
import {
  productExtractionInputSchema,
  type ProductExtractionInput,
} from '../../application/schemas/product-extraction-input.schema.js';
import { partialProductSchema, type PartialProduct } from '../../domain/partial-product.schema.js';
import {
  successfulProductResultSchema,
  type SuccessfulProductResult,
} from '../../domain/product-result.schema.js';
import { BrlPriceFormatter } from './brl-price-formatter.js';

export class LayeredProductResponseExtractor implements ProductResponseExtractor {
  constructor(
    private readonly sourceExtractors: ProductSourceExtractor[],
    private readonly priceFormatter = new BrlPriceFormatter(),
  ) {}

  extract(input: ProductExtractionInput): SuccessfulProductResult {
    const validatedInput = productExtractionInputSchema.parse(input);
    const product = this.sourceExtractors.reduce<PartialProduct>(
      (current, extractor) => this.merge(current, extractor.extract(validatedInput)),
      {},
    );
    const validatedProduct = partialProductSchema.parse(product);

    if (validatedProduct.enabled === false || validatedProduct.availability === 'UNAVAILABLE') {
      throw new ProductExtractionError('UNAVAILABLE', 'Product unavailable');
    }

    if (validatedProduct.title === null || validatedProduct.title === undefined) {
      throw new ProductExtractionError('PARSE_ERROR', 'Product title not found');
    }

    if (
      validatedProduct.normalPrice === null ||
      validatedProduct.normalPrice === undefined
    ) {
      throw new ProductExtractionError('PARSE_ERROR', 'Product price not found');
    }

    return successfulProductResultSchema.parse({
      title: validatedProduct.title,
      normal_price: this.priceFormatter.format(validatedProduct.normalPrice),
      discount_price:
        validatedProduct.discountPrice === null ||
        validatedProduct.discountPrice === undefined
          ? null
          : this.priceFormatter.format(validatedProduct.discountPrice),
      product_url: validatedInput.productUrl,
      image_url: validatedProduct.imageUrl ?? null,
      status: 'success',
      error_message: null,
    });
  }

  private merge(current: PartialProduct, candidate: PartialProduct | null): PartialProduct {
    if (candidate === null) {
      return current;
    }

    return {
      title: current.title ?? candidate.title,
      normalPrice: current.normalPrice ?? candidate.normalPrice,
      discountPrice: current.discountPrice ?? candidate.discountPrice,
      imageUrl: current.imageUrl ?? candidate.imageUrl,
      availability: current.availability ?? candidate.availability,
      enabled: current.enabled ?? candidate.enabled,
    };
  }
}
