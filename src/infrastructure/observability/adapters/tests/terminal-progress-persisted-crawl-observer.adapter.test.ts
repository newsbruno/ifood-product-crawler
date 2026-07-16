import { describe, expect, it } from 'vitest';

import type { TerminalOutput } from '../../interfaces/terminal-output.interface.js';
import { TerminalProgressPersistedCrawlObserverAdapter } from '../terminal-progress-persisted-crawl-observer.adapter.js';

class RecordingTerminalOutput implements TerminalOutput {
  readonly values: string[] = [];

  constructor(
    readonly interactive: boolean,
    readonly columns = 120,
  ) {}

  write(value: string): void {
    this.values.push(value);
  }
}

describe('TerminalProgressPersistedCrawlObserverAdapter', () => {
  it('renders real-time progress with processed, success and failure counts', () => {
    const output = new RecordingTerminalOutput(true);
    const observer = new TerminalProgressPersistedCrawlObserverAdapter(output);

    observer.observe({
      event: 'run_progress',
      run_id: '11111111-1111-4111-8111-111111111111',
      occurred_at: '2026-07-14T00:00:00.000Z',
      total_input: 100,
      processed: 25,
      successes: 20,
      failures: 5,
      remaining: 75,
      success_rate: 80,
    });

    expect(output.values.join('')).toContain('25.0%');
    expect(output.values.join('')).toContain('25/100');
    expect(output.values.join('')).toContain('sucessos: 20');
    expect(output.values.join('')).toContain('falhas: 5');
  });

  it('prints the final measured summary', () => {
    const output = new RecordingTerminalOutput(false);
    const observer = new TerminalProgressPersistedCrawlObserverAdapter(output);

    observer.observe({
      event: 'run_finished',
      run_id: '11111111-1111-4111-8111-111111111111',
      occurred_at: '2026-07-14T00:00:00.000Z',
      status: 'completed',
      total_input: 10,
      processed: 10,
      successes: 9,
      failures: 1,
      success_rate: 90,
      elapsed_ms: 65_000,
    });

    expect(output.values.join('')).toContain('9 sucessos');
    expect(output.values.join('')).toContain('1 falhas');
    expect(output.values.join('')).toContain('90.00%');
    expect(output.values.join('')).toContain('00:01:05');
  });
});
