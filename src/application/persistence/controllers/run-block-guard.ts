import type { EpochClock } from '../../interfaces/epoch-clock.interface.js';
import type { CrawlRunInterrupter } from '../interfaces/crawl-run-interrupter.interface.js';
import type { RunExecutionLifecycle } from '../interfaces/run-execution-lifecycle.interface.js';
import {
  activateRunSignalControllerInputSchema,
  type ActivateRunSignalControllerInput,
} from '../schemas/activate-run-signal-controller-input.schema.js';

export class RunBlockGuard implements RunExecutionLifecycle {
  private activeRunId: string | null = null;
  private triggered = false;

  constructor(
    private readonly interrupter: CrawlRunInterrupter,
    private readonly clock: EpochClock,
    private readonly onError: (error: unknown) => void = () => {},
  ) {}

  start(input: ActivateRunSignalControllerInput): void {
    const validatedInput = activateRunSignalControllerInputSchema.parse(input);
    this.activeRunId = validatedInput.runId;
    this.triggered = false;
  }

  stop(): void {
    this.activeRunId = null;
  }

  trigger(): void {
    if (this.activeRunId === null || this.triggered) {
      return;
    }

    this.triggered = true;
    try {
      this.interrupter.interruptRun({
        runId: this.activeRunId,
        interruptedAt: new Date(this.clock.now()).toISOString(),
      });
    } catch (error) {
      this.onError(error);
    }
  }

  wasTriggered(): boolean {
    return this.triggered;
  }
}
