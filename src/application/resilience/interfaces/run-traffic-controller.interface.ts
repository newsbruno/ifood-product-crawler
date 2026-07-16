import type { ProductCrawlObservation } from '../../../domain/product-crawl-observation.schema.js';
import type { RunTrafficProtectionState } from '../../../domain/run-traffic-protection-state.schema.js';
import type { AttemptStartGate } from '../../interfaces/attempt-start-gate.interface.js';

export interface RunTrafficController extends AttemptStartGate {
  observe(observation: ProductCrawlObservation): void;
  getState(): RunTrafficProtectionState;
}
