import type { BrowserName } from '../../infrastructure/playwright/browser-name.schema.js';
import type { SupervisedCrawlRunner } from '../../application/supervision/interfaces/supervised-crawl-runner.interface.js';
import type { SupervisedCrawlCycleOutcome } from '../../application/supervision/schemas/supervised-crawl-cycle-outcome.schema.js';
import { PersistedCrawlController } from '../controllers/persisted-crawl.controller.js';

export interface SupervisedCrawlRunnerConfig {
  filePath: string;
  databasePath: string;
  browserName: BrowserName;
  concurrency: number;
  maxStarts: number;
  intervalMs: number;
  staleAfterMs: number;
}

export class PersistedSupervisedCrawlRunner implements SupervisedCrawlRunner {
  constructor(
    private readonly config: SupervisedCrawlRunnerConfig,
    private readonly controller = new PersistedCrawlController(),
  ) {}

  start(): Promise<SupervisedCrawlCycleOutcome> {
    return this.controller.execute({
      mode: 'create',
      filePath: this.config.filePath,
      databasePath: this.config.databasePath,
      browserName: this.config.browserName,
      concurrency: this.config.concurrency,
      maxStarts: this.config.maxStarts,
      intervalMs: this.config.intervalMs,
    });
  }

  resume(runId: string): Promise<SupervisedCrawlCycleOutcome> {
    return this.controller.execute({
      mode: 'resume',
      runId,
      databasePath: this.config.databasePath,
      browserName: this.config.browserName,
      concurrency: this.config.concurrency,
      maxStarts: this.config.maxStarts,
      intervalMs: this.config.intervalMs,
      staleAfterMs: this.config.staleAfterMs,
    });
  }

  // Passada final: o runtime é recriado a cada ciclo e lê BLOCK_STRATEGY do
  // ambiente, então a troca abaixo faz os bloqueios restantes virarem resultado
  // definitivo — a execução completa e os exports finais são gerados.
  finalize(runId: string): Promise<SupervisedCrawlCycleOutcome> {
    process.env.BLOCK_STRATEGY = 'continue';
    return this.resume(runId);
  }
}
