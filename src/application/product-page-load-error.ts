import {
  classifiedErrorSchema,
  type ClassifiedError,
} from '../domain/classified-error.schema.js';
import {
  productCrawlDiagnosticsSchema,
  type ProductCrawlDiagnostics,
} from '../domain/product-crawl-diagnostics.schema.js';

export class ProductPageLoadError extends Error {
  readonly classifiedError: ClassifiedError;
  readonly diagnostics: ProductCrawlDiagnostics;

  constructor(
    classifiedError: ClassifiedError,
    diagnostics: ProductCrawlDiagnostics,
  ) {
    super(classifiedError.message);
    this.name = 'ProductPageLoadError';
    this.classifiedError = classifiedErrorSchema.parse(classifiedError);
    this.diagnostics = productCrawlDiagnosticsSchema.parse(diagnostics);
  }
}
