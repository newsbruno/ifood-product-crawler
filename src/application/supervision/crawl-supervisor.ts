import type { EpochClock } from '../interfaces/epoch-clock.interface.js';
import type { Sleeper } from '../interfaces/sleeper.interface.js';
import type { BlockClearanceProbe } from './interfaces/block-clearance-probe.interface.js';
import type { SupervisedCrawlRunner } from './interfaces/supervised-crawl-runner.interface.js';
import type { SupervisorReporter } from './interfaces/supervisor-reporter.interface.js';
import {
  crawlSupervisorOptionsSchema,
  type CrawlSupervisorOptions,
} from './schemas/crawl-supervisor-options.schema.js';
import {
  crawlSupervisorResultSchema,
  type CrawlSupervisorResult,
} from './schemas/crawl-supervisor-result.schema.js';

export class CrawlSupervisor {
  private readonly options: CrawlSupervisorOptions;

  constructor(
    private readonly runner: SupervisedCrawlRunner,
    private readonly sleeper: Sleeper,
    options: CrawlSupervisorOptions | (Omit<CrawlSupervisorOptions, 'budgetMs'> & { budgetMs?: number | null }),
    private readonly probe: BlockClearanceProbe | null = null,
    private readonly reporter: SupervisorReporter | null = null,
    private readonly epochClock: EpochClock = { now: () => Date.now() },
  ) {
    this.options = crawlSupervisorOptionsSchema.parse(options);
  }

  async run(): Promise<CrawlSupervisorResult> {
    const startedAtMs = this.epochClock.now();
    let outcome = await this.runner.start();
    let cycles = 0;

    while (outcome.status === 'blocked') {
      if (cycles >= this.options.maxCycles) {
        return this.finalize(outcome.runId, cycles, 'cycle limit reached');
      }
      if (this.isBudgetExceeded(startedAtMs)) {
        return this.finalize(outcome.runId, cycles, 'time budget exhausted');
      }

      cycles += 1;
      this.reporter?.report(
        `Sustained blocking detected. Cooldown ${this.cooldownSeconds()}s before cycle ${cycles}/${this.options.maxCycles}.`,
      );
      await this.sleeper.sleep(this.options.cooldownMs);

      if (this.probe !== null && !(await this.probe.isClear())) {
        this.reporter?.report(
          'Probe still blocked after cooldown. Not resuming yet.',
        );
        continue;
      }

      this.reporter?.report(`Resuming run ${outcome.runId}.`);
      outcome = await this.runner.resume(outcome.runId);
    }

    return crawlSupervisorResultSchema.parse({
      status: outcome.status === 'completed' ? 'completed' : 'stopped',
      cycles,
      runId: outcome.runId,
    });
  }

  private async finalize(
    runId: string | null,
    cycles: number,
    reason: string,
  ): Promise<CrawlSupervisorResult> {
    if (runId === null) {
      return crawlSupervisorResultSchema.parse({
        status: 'exhausted',
        cycles,
        runId,
      });
    }

    this.reporter?.report(
      `${reason}. Finalizing run ${runId}: remaining blocked URLs become definitive results and the export files are written.`,
    );
    const outcome = await this.runner.finalize(runId);

    return crawlSupervisorResultSchema.parse({
      status: outcome.status === 'completed' ? 'finalized' : 'exhausted',
      cycles,
      runId: outcome.runId,
    });
  }

  private isBudgetExceeded(startedAtMs: number): boolean {
    if (this.options.budgetMs === null) {
      return false;
    }

    // Considera o cooldown que ainda seria gasto: se ele estourar o orçamento,
    // melhor finalizar agora do que dormir para finalizar depois.
    return (
      this.epochClock.now() - startedAtMs + this.options.cooldownMs >=
      this.options.budgetMs
    );
  }

  private cooldownSeconds(): number {
    return Math.round(this.options.cooldownMs / 1000);
  }
}
