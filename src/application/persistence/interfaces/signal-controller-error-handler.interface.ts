import type { ProcessSignal } from '../../schemas/process-signal.schema.js';

export interface SignalControllerErrorHandler {
  handle(error: unknown, signal: ProcessSignal): void;
}
