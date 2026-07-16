import type { RunExecutionLifecycle } from '../interfaces/run-execution-lifecycle.interface.js';
import type { ActivateRunSignalControllerInput } from '../schemas/activate-run-signal-controller-input.schema.js';

export class CompositeRunExecutionLifecycle implements RunExecutionLifecycle {
  constructor(private readonly listeners: readonly RunExecutionLifecycle[]) {}

  start(input: ActivateRunSignalControllerInput): void {
    for (const listener of this.listeners) {
      listener.start(input);
    }
  }

  stop(): void {
    for (const listener of this.listeners) {
      listener.stop();
    }
  }
}
