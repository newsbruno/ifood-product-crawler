import type { CrawlErrorCode } from '../domain/classified-error.schema.js';

export class ProductExtractionError extends Error {
  constructor(
    readonly code: Extract<CrawlErrorCode, 'PARSE_ERROR' | 'UNAVAILABLE'>,
    message: string,
  ) {
    super(message);
    this.name = 'ProductExtractionError';
  }
}
