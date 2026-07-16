import type { ProductSourceExtractor } from '../../application/interfaces/product-source-extractor.interface.js';
import type { ProductExtractionInput } from '../../application/schemas/product-extraction-input.schema.js';
import type { PartialProduct } from '../../domain/partial-product.schema.js';

export class IfoodMetadataSourceExtractor implements ProductSourceExtractor {
  extract(input: ProductExtractionInput): PartialProduct | null {
    const title = this.readProductTitle(input.metadata.title);

    if (title === null && input.metadata.imageUrl === null) {
      return null;
    }

    return {
      title,
      imageUrl: input.metadata.imageUrl,
    };
  }

  private readProductTitle(title: string | null): string | null {
    if (title === null) {
      return null;
    }

    const [productTitle] = title.split(/\s+\|\s+/);
    const normalized = productTitle?.trim() ?? '';
    return normalized.length === 0 ? null : normalized;
  }
}
