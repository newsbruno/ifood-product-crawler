import type { CloseableBatchCrawlObserver } from '../../../application/observability/interfaces/closeable-batch-crawl-observer.interface.js';
import type { BatchCrawlEvent } from '../../../application/observability/schemas/batch-crawl-event.schema.js';
import type { TerminalOutput } from '../interfaces/terminal-output.interface.js';
import { NodeStderrOutputAdapter } from './node-stderr-output.adapter.js';

export class TerminalProgressBatchCrawlObserverAdapter
  implements CloseableBatchCrawlObserver
{
  private progressRendered = false;
  private heartbeat: NodeJS.Timeout | null = null;
  private startedAt = 0;
  private progress: {
    navigationTasks: number;
    processedTasks: number;
    activeTasks: number;
    successes: number;
    unavailable: number;
    blocked: number;
    failures: number;
    remaining: number;
  } | null = null;

  constructor(
    private readonly output: TerminalOutput = new NodeStderrOutputAdapter(),
  ) {}

  observe(event: BatchCrawlEvent): void {
    switch (event.event) {
      case 'batch_started':
        this.startedAt = Date.now();
        this.progress = {
          navigationTasks: event.navigationTasks,
          processedTasks: 0,
          activeTasks: 0,
          successes: 0,
          unavailable: 0,
          blocked: 0,
          failures: 0,
          remaining: event.navigationTasks,
        };
        this.output.write(
          `Lote iniciado: ${event.selectedRows} linhas selecionadas, ${event.navigationTasks} URLs únicas.\n`,
        );
        this.startHeartbeat();
        this.renderProgress();
        return;
      case 'batch_task_started':
        this.progress = event;
        this.renderProgress();
        return;
      case 'batch_progress':
        this.progress = event;
        this.renderProgress();
        return;
      case 'batch_finished': {
        this.stopHeartbeat();
        this.finishProgress();
        const otherErrors = event.failures - event.unavailable - event.blocked;
        this.output.write(
          `Lote concluído: ${event.processedRows} linhas processadas em ${this.formatDuration(event.elapsedMs)} | extraídas: ${event.successes} (${event.successRate.toFixed(2)}%) | indisponíveis: ${event.unavailable} | bloqueadas: ${event.blocked} | outros erros: ${otherErrors}.\n`,
        );
        return;
      }
    }
  }

  async close(): Promise<void> {
    this.stopHeartbeat();
    this.finishProgress();
  }

  private renderProgress(): void {
    if (this.progress === null) {
      return;
    }

    const ratio = this.progress.navigationTasks === 0
      ? 1
      : this.progress.processedTasks / this.progress.navigationTasks;
    const elapsedMs = Math.max(0, Date.now() - this.startedAt);
    const line = this.formatProgressLine(ratio, elapsedMs);

    this.output.write(
      this.output.interactive ? `\r\u001B[2K${line}` : `${line}\n`,
    );
    this.progressRendered = this.output.interactive;
  }

  private formatProgressLine(ratio: number, elapsedMs: number): string {
    if (this.progress === null) {
      return '';
    }

    const percentage = ratio * 100;
    const elapsed = this.formatDuration(elapsedMs);
    const otherErrors =
      this.progress.failures - this.progress.unavailable - this.progress.blocked;

    if (this.output.columns < 75) {
      const bar = this.createBar(ratio, 6);
      return `[${bar}] ${percentage.toFixed(0)}% ${this.progress.processedTasks}/${this.progress.navigationTasks} | A:${this.progress.activeTasks} S:${this.progress.successes} U:${this.progress.unavailable} B:${this.progress.blocked} E:${otherErrors} | ${elapsed}`;
    }

    if (this.output.columns < 110) {
      const bar = this.createBar(ratio, 10);
      return `[${bar}] ${percentage.toFixed(1)}% ${this.progress.processedTasks}/${this.progress.navigationTasks} | ativos:${this.progress.activeTasks} ok:${this.progress.successes} indisp:${this.progress.unavailable} bloq:${this.progress.blocked} err:${otherErrors} | ${elapsed}`;
    }

    const bar = this.createBar(ratio, 20);
    return `[${bar}] ${percentage.toFixed(1).padStart(5)}% | ${this.progress.processedTasks}/${this.progress.navigationTasks} URLs | em andamento: ${this.progress.activeTasks} | sucessos: ${this.progress.successes} | indisponíveis: ${this.progress.unavailable} | bloqueadas: ${this.progress.blocked} | erros: ${otherErrors} | restantes: ${this.progress.remaining} | tempo: ${elapsed}`;
  }

  private createBar(ratio: number, segments: number): string {
    const completedSegments = Math.min(segments, Math.floor(ratio * segments));
    return `${'█'.repeat(completedSegments)}${'░'.repeat(segments - completedSegments)}`;
  }

  private startHeartbeat(): void {
    if (!this.output.interactive || this.heartbeat !== null) {
      return;
    }

    this.heartbeat = setInterval(() => this.renderProgress(), 1_000);
    this.heartbeat.unref();
  }

  private stopHeartbeat(): void {
    if (this.heartbeat === null) {
      return;
    }

    clearInterval(this.heartbeat);
    this.heartbeat = null;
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
