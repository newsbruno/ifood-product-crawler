import type { EpochClock } from '../../interfaces/epoch-clock.interface.js';
import type { ProcessSignalSource } from '../../interfaces/process-signal-source.interface.js';
import type { ProcessSignal } from '../../schemas/process-signal.schema.js';
import type { CrawlRunInterrupter } from '../interfaces/crawl-run-interrupter.interface.js';
import type { SignalControllerErrorHandler } from '../interfaces/signal-controller-error-handler.interface.js';
import type { RunExecutionLifecycle } from '../interfaces/run-execution-lifecycle.interface.js';
import {
  activateRunSignalControllerInputSchema,
  type ActivateRunSignalControllerInput,
} from '../schemas/activate-run-signal-controller-input.schema.js';

export class PersistedRunSignalController implements RunExecutionLifecycle {
  private activeRunId: string | null = null;
  private interruptionRequested = false;
  private unsubscribe: (() => void) | null = null;

  constructor(
    private readonly interrupter: CrawlRunInterrupter,
    private readonly signalSource: ProcessSignalSource,
    private readonly clock: EpochClock,
    private readonly errorHandler: SignalControllerErrorHandler,
  ) {}

  start(input: ActivateRunSignalControllerInput): void {
    const validatedInput = activateRunSignalControllerInputSchema.parse(input);
    this.stop();
    this.activeRunId = validatedInput.runId;
    this.interruptionRequested = false;
    this.unsubscribe = this.signalSource.subscribe((signal) => {
      this.handleSignal(signal);
    });
  }

  stop(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.activeRunId = null;
    this.interruptionRequested = false;
  }

  private handleSignal(signal: ProcessSignal): void {
    if (this.activeRunId === null || this.interruptionRequested) {
      return;
    }

    this.interruptionRequested = true;
    try {
      this.interrupter.interruptRun({
        runId: this.activeRunId,
        interruptedAt: new Date(this.clock.now()).toISOString(),
      });
    } catch (error) {
      this.interruptionRequested = false;
      this.errorHandler.handle(error, signal);
    }
  }
}
