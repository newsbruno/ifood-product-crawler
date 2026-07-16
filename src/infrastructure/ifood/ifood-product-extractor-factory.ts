import type { ProductResponseExtractor } from '../../application/interfaces/product-response-extractor.interface.js';
import { IfoodDomSourceExtractor } from './ifood-dom-source-extractor.js';
import { IfoodEmbeddedProductSourceExtractor } from './ifood-embedded-product-source-extractor.js';
import { IfoodItemResponseSourceExtractor } from './ifood-item-response-source-extractor.js';
import { IfoodJsonLdSourceExtractor } from './ifood-json-ld-source-extractor.js';
import { IfoodMetadataSourceExtractor } from './ifood-metadata-source-extractor.js';
import { LayeredProductResponseExtractor } from './layered-product-response-extractor.js';

export class IfoodProductExtractorFactory {
  create(): ProductResponseExtractor {
    return new LayeredProductResponseExtractor([
      new IfoodItemResponseSourceExtractor(),
      new IfoodJsonLdSourceExtractor(),
      new IfoodEmbeddedProductSourceExtractor(),
      new IfoodMetadataSourceExtractor(),
      new IfoodDomSourceExtractor(),
    ]);
  }
}
