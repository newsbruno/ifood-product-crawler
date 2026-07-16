import type { FailureEvidenceRecorder } from '../../../application/observability/interfaces/failure-evidence-recorder.interface.js';
import type { FailureEvidenceSelector } from '../../../application/observability/interfaces/failure-evidence-selector.interface.js';
import type { IfoodMetadataSanitizer } from '../../ifood/ifood-metadata-sanitizer.js';
import type { IfoodItemApiReader } from '../../ifood/ifood-item-api-reader.js';
import type { ChallengeDetector } from '../challenge-detector.js';
import type { DomProductReader } from '../dom-product-reader.js';
import type { EmbeddedProductReader } from '../embedded-product-reader.js';
import type { JsonLdReader } from '../json-ld-reader.js';
import type { PageMetadataReader } from '../page-metadata-reader.js';
import type { PlaywrightProductPageGatewayOptions } from './playwright-product-page-gateway-options.interface.js';

export interface PlaywrightProductPageGatewayDependencies {
  metadataReader?: PageMetadataReader;
  metadataSanitizer?: IfoodMetadataSanitizer;
  itemApiReader?: IfoodItemApiReader;
  embeddedProductReader?: EmbeddedProductReader;
  jsonLdReader?: JsonLdReader;
  domProductReader?: DomProductReader;
  challengeDetector?: ChallengeDetector;
  options?: PlaywrightProductPageGatewayOptions;
  evidenceSelector?: FailureEvidenceSelector;
  evidenceRecorder?: FailureEvidenceRecorder;
}
