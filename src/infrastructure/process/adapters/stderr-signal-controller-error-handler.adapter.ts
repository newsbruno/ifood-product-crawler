import type { SignalControllerErrorHandler } from '../../../application/persistence/interfaces/signal-controller-error-handler.interface.js';
import type { ProcessSignal } from '../../../application/schemas/process-signal.schema.js';

export class StderrSignalControllerErrorHandlerAdapter
  implements SignalControllerErrorHandler
{
  handle(error: unknown, signal: ProcessSignal): void {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(
      `${JSON.stringify({ level: 'error', signal, message })}\n`,
    );
  }
}
