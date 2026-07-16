import type { CloseablePersistedCrawlObserver } from '../../../application/observability/interfaces/closeable-persisted-crawl-observer.interface.js';
import type { PersistedCrawlEvent } from '../../../application/observability/schemas/persisted-crawl-event.schema.js';
import { NodeStderrOutputAdapter } from './node-stderr-output.adapter.js';
import type { TerminalOutput } from '../interfaces/terminal-output.interface.js';

export class TerminalProgressPersistedCrawlObserverAdapter
  implements CloseablePersistedCrawlObserver
{
  private progressRendered = false;

  constructor(
    private readonly output: TerminalOutput = new NodeStderrOutputAdapter(),
  ) {}

  observe(event: PersistedCrawlEvent): void {
    switch (event.event) {
      case 'run_started':
        this.output.write(
          `Execução ${event.run_id} iniciada: ${event.total_input} linhas, ${event.total_unique} URLs únicas, ${event.concurrency} workers.\n`,
        );
        return;
      case 'run_progress':
        this.renderProgress(event);
        return;
      case 'run_finished':
        this.finishProgress();
        this.output.write(
          `Execução ${event.status}: ${event.processed}/${event.total_input} processadas, ${event.successes} sucessos, ${event.failures} falhas, ${event.success_rate.toFixed(2)}% de sucesso, ${this.formatDuration(event.elapsed_ms)}.\n`,
        );
        return;
      case 'run_exported':
        this.output.write(
          `Arquivos exportados em ${event.products_json_path}, ${event.products_csv_path} e ${event.summary_json_path}.\n`,
        );
        return;
      default:
        return;
    }
  }

  async close(): Promise<void> {
    this.finishProgress();
  }

  private renderProgress(
    event: Extract<PersistedCrawlEvent, { event: 'run_progress' }>,
  ): void {
    const ratio =
      event.total_input === 0 ? 1 : event.processed / event.total_input;
    const completedSegments = Math.min(20, Math.floor(ratio * 20));
    const bar = `${'█'.repeat(completedSegments)}${'░'.repeat(20 - completedSegments)}`;
    const line = `[${bar}] ${(ratio * 100).toFixed(1).padStart(5)}% | ${event.processed}/${event.total_input} | sucessos: ${event.successes} | falhas: ${event.failures} | restantes: ${event.remaining}`;

    this.output.write(
      this.output.interactive ? `\r${line}` : `${line}\n`,
    );
    this.progressRendered = this.output.interactive;
  }

  private finishProgress(): void {
    if (!this.progressRendered) {
      return;
    }
    this.output.write('\n');
    this.progressRendered = false;
  }

  private formatDuration(durationMs: number): string {
    const totalSeconds = Math.floor(durationMs / 1_000);
    const hours = Math.floor(totalSeconds / 3_600);
    const minutes = Math.floor((totalSeconds % 3_600) / 60);
    const seconds = totalSeconds % 60;

    return [hours, minutes, seconds]
      .map((value) => String(value).padStart(2, '0'))
      .join(':');
  }
}
