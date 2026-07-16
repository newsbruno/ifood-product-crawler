import type { CrawlErrorCode } from '../../../domain/classified-error.schema.js';
import type { ProductPageSnapshot } from '../../../application/schemas/product-page-snapshot.schema.js';
import type { FailureEvidenceSelector } from '../../../application/observability/interfaces/failure-evidence-selector.interface.js';
import type { ProductPageErrorClassifier } from '../../../application/interfaces/product-page-error-classifier.interface.js';

export class IfoodFailureEvidenceSelector implements FailureEvidenceSelector {
  constructor(
    private readonly pageErrorClassifier: ProductPageErrorClassifier,
  ) {}

  select(snapshot: ProductPageSnapshot): CrawlErrorCode | null {
    const pageError = this.pageErrorClassifier.classify(snapshot);
    if (pageError !== null) {
      return pageError.code;
    }

    const hasStructuredCandidate =
      snapshot.itemResponse?.payload !== null &&
      snapshot.itemResponse?.payload !== undefined;
    const hasFallbackCandidate =
      snapshot.jsonLdPayloads.length > 0 ||
      snapshot.embeddedProduct !== null ||
      snapshot.domProduct !== null ||
      snapshot.metadata.title !== null;

    return hasStructuredCandidate || hasFallbackCandidate ? null : 'PARSE_ERROR';
  }
}
