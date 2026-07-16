import type { AttemptStartGate } from '../../interfaces/attempt-start-gate.interface.js';
import type { ProductCrawlObservation } from '../../../domain/product-crawl-observation.schema.js';
import {
  runTrafficProtectionStateSchema,
  type RunTrafficProtectionState,
} from '../../../domain/run-traffic-protection-state.schema.js';
import type { RunTrafficController } from '../interfaces/run-traffic-controller.interface.js';

// Estratégia "continue": mantém apenas o limitador de taxa. Bloqueios viram
// resultado terminal do trabalho em vez de pausas adaptativas ou interrupção
// da execução — usado quando o objetivo é completar a lista em uma passada.
export class PassthroughRunTrafficController implements RunTrafficController {
  constructor(private readonly startGate: AttemptStartGate) {}

  async acquire(): Promise<void> {
    await this.startGate.acquire();
  }

  observe(_observation: ProductCrawlObservation): void {}

  getState(): RunTrafficProtectionState {
    return runTrafficProtectionStateSchema.parse({
      protectionSignals: 0,
      observationsInWindow: 0,
      pauseCount: 0,
      totalPauseMs: 0,
      pauseUntilEpochMs: null,
    });
  }
}
