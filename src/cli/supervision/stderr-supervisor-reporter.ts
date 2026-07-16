import type { SupervisorReporter } from '../../application/supervision/interfaces/supervisor-reporter.interface.js';

export class StderrSupervisorReporter implements SupervisorReporter {
  report(message: string): void {
    process.stderr.write(
      `${JSON.stringify({ level: 'info', event: 'supervisor', message })}\n`,
    );
  }
}
