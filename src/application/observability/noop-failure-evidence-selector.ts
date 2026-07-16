import type { CrawlErrorCode } from '../../domain/classified-error.schema.js';
import type { ProductPageSnapshot } from '../schemas/product-page-snapshot.schema.js';
import type { FailureEvidenceSelector } from './interfaces/failure-evidence-selector.interface.js';

export class NoopFailureEvidenceSelector implements FailureEvidenceSelector {
  select(_snapshot: ProductPageSnapshot): CrawlErrorCode | null {
    return null;
  }
}
