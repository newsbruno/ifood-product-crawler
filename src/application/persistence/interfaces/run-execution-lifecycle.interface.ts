import type { ActivateRunSignalControllerInput } from '../schemas/activate-run-signal-controller-input.schema.js';

export interface RunExecutionLifecycle {
  start(input: ActivateRunSignalControllerInput): void;
  stop(): void;
}
