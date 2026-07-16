import type { SupervisedCrawlCycleOutcome } from '../schemas/supervised-crawl-cycle-outcome.schema.js';

export interface SupervisedCrawlRunner {
  start(): Promise<SupervisedCrawlCycleOutcome>;
  resume(runId: string): Promise<SupervisedCrawlCycleOutcome>;
  finalize(runId: string): Promise<SupervisedCrawlCycleOutcome>;
}
