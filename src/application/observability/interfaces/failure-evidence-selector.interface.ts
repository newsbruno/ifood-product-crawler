import type { CrawlErrorCode } from '../../../domain/classified-error.schema.js';
import type { ProductPageSnapshot } from '../../schemas/product-page-snapshot.schema.js';

export interface FailureEvidenceSelector {
  select(snapshot: ProductPageSnapshot): CrawlErrorCode | null;
}
