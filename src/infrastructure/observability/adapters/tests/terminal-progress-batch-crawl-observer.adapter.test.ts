import { afterEach, describe, expect, it, vi } from 'vitest';

import type { TerminalOutput } from '../../interfaces/terminal-output.interface.js';
import { TerminalProgressBatchCrawlObserverAdapter } from '../terminal-progress-batch-crawl-observer.adapter.js';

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

describe('TerminalProgressBatchCrawlObserverAdapter', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders live progress for unique navigation URLs', () => {
    const output = new RecordingTerminalOutput(true);
    const observer = new TerminalProgressBatchCrawlObserverAdapter(output);

    observer.observe({
      event: 'batch_progress',
      navigationTasks: 20,
      processedTasks: 5,
      activeTasks: 2,
      successes: 4,
      unavailable: 1,
      blocked: 0,
      failures: 1,
      remaining: 15,
    });

    expect(output.values.join('')).toContain('25.0%');
    expect(output.values.join('')).toContain('5/20 URLs');
    expect(output.values.join('')).toContain('em andamento: 2');
    expect(output.values.join('')).toContain('sucessos: 4');
    expect(output.values.join('')).toContain('indisponíveis: 1');
    expect(output.values.join('')).toContain('bloqueadas: 0');
    expect(output.values.join('')).toContain('erros: 0');
  });

  it('prints the final row summary and elapsed time', () => {
    const output = new RecordingTerminalOutput(false);
    const observer = new TerminalProgressBatchCrawlObserverAdapter(output);

    observer.observe({
      event: 'batch_finished',
      processedRows: 20,
      successes: 18,
      unavailable: 1,
      blocked: 1,
      failures: 2,
      successRate: 90,
      elapsedMs: 65_000,
    });

    expect(output.values.join('')).toContain('20 linhas processadas');
    expect(output.values.join('')).toContain('extraídas: 18');
    expect(output.values.join('')).toContain('indisponíveis: 1');
    expect(output.values.join('')).toContain('bloqueadas: 1');
    expect(output.values.join('')).toContain('outros erros: 0');
    expect(output.values.join('')).toContain('90.00%');
    expect(output.values.join('')).toContain('00:01:05');
  });

  it('updates elapsed time while URLs are still running', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-07-14T00:00:00.000Z'));
    const output = new RecordingTerminalOutput(true);
    const observer = new TerminalProgressBatchCrawlObserverAdapter(output);

    observer.observe({
      event: 'batch_started',
      sourceFile: 'input.xlsx',
      selectedRows: 20,
      navigationTasks: 20,
    });
    observer.observe({
      event: 'batch_task_started',
      navigationTasks: 20,
      processedTasks: 0,
      activeTasks: 2,
      successes: 0,
      unavailable: 0,
      blocked: 0,
      failures: 0,
      remaining: 20,
    });
    await vi.advanceTimersByTimeAsync(2_000);
    await observer.close();

    expect(output.values.join('')).toContain('em andamento: 2');
    expect(output.values.join('')).toContain('tempo: 00:00:02');
  });

  it('uses a compact single-line layout in narrow terminals', () => {
    const output = new RecordingTerminalOutput(true, 60);
    const observer = new TerminalProgressBatchCrawlObserverAdapter(output);

    observer.observe({
      event: 'batch_started',
      sourceFile: 'input.xlsx',
      selectedRows: 20,
      navigationTasks: 20,
    });
    observer.observe({
      event: 'batch_task_started',
      navigationTasks: 20,
      processedTasks: 0,
      activeTasks: 2,
      successes: 0,
      unavailable: 0,
      blocked: 0,
      failures: 0,
      remaining: 20,
    });

    const renderedLine = output.values.at(-1)?.replace('\r\u001B[2K', '');

    expect(renderedLine).toBeDefined();
    expect(renderedLine!.length).toBeLessThanOrEqual(60);
    expect(renderedLine).toContain('A:2 S:0 U:0 B:0 E:0');
  });
});
