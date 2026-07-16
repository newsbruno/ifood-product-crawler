import type { CloseablePersistedCrawlObserver } from '../../../application/observability/interfaces/closeable-persisted-crawl-observer.interface.js';
import type { PersistedCrawlEvent } from '../../../application/observability/schemas/persisted-crawl-event.schema.js';
import type { EpochClock } from '../../../application/interfaces/epoch-clock.interface.js';
import type { BuildCrawlRunReport } from '../../../application/reporting/build-crawl-run-report.js';
import type { CrawlRunReportExporter } from '../../../application/reporting/interfaces/crawl-run-report-exporter.interface.js';

// Mantém os arquivos de saída (products_output.*, execution_summary.*) sempre
// atualizados durante a execução: mesmo que o processo pare a qualquer momento,
// o último estado exportado permanece salvo em disco.
export class LiveRunExportObserverAdapter
  implements CloseablePersistedCrawlObserver
{
  private runId: string | null = null;
  private lastExportEpochMs = 0;
  private pendingWrite: Promise<void> = Promise.resolve();

  constructor(
    private readonly reportBuilder: BuildCrawlRunReport,
    private readonly reportExporter: CrawlRunReportExporter,
    private readonly outputDirectory: string,
    private readonly epochClock: EpochClock,
    private readonly minimumIntervalMs = 15_000,
    private readonly onError: (error: unknown) => void = () => {},
  ) {}

  observe(event: PersistedCrawlEvent): void {
    if ('run_id' in event && typeof event.run_id === 'string') {
      this.runId = event.run_id;
    }

    if (event.event !== 'run_progress') {
      return;
    }

    const now = this.epochClock.now();
    if (now - this.lastExportEpochMs < this.minimumIntervalMs) {
      return;
    }

    this.lastExportEpochMs = now;
    this.exportSnapshot();
  }

  async close(): Promise<void> {
    this.exportSnapshot();
    await this.pendingWrite;
  }

  private exportSnapshot(): void {
    if (this.runId === null) {
      return;
    }

    try {
      // A leitura do banco é síncrona e acontece aqui; apenas a escrita dos
      // arquivos é assíncrona e fica encadeada para o close() poder aguardar.
      const report = this.reportBuilder.execute({
        runId: this.runId,
        allowPartial: true,
        asOf: new Date(this.epochClock.now()).toISOString(),
      });
      this.pendingWrite = this.pendingWrite
        .then(() =>
          this.reportExporter.export({
            report,
            outputDirectory: this.outputDirectory,
          }),
        )
        .then(() => undefined)
        .catch((error: unknown) => this.onError(error));
    } catch (error) {
      this.onError(error);
    }
  }
}
