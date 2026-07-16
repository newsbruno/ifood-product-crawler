import type { RunStatus } from '../../../domain/persistence/run-status.schema.js';

export class CrawlRunStateConflictError extends Error {
  constructor(runId: string, actualStatus: RunStatus) {
    super(`Crawl run ${runId} cannot resume from ${actualStatus}`);
    this.name = 'CrawlRunStateConflictError';
  }
}
