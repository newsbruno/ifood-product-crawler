import type { TerminalOutput } from '../interfaces/terminal-output.interface.js';

export class NodeStderrOutputAdapter implements TerminalOutput {
  readonly interactive = process.stderr.isTTY === true;

  get columns(): number {
    return process.stderr.columns ?? 80;
  }

  write(value: string): void {
    process.stderr.write(value);
  }
}
