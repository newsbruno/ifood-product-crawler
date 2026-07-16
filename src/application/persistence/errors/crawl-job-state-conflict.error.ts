import type { PersistedJobStatus } from '../../../domain/persistence/job-status.schema.js';

export class CrawlJobStateConflictError extends Error {
  constructor(
    jobId: string,
    expectedStatus: PersistedJobStatus,
    actualStatus: PersistedJobStatus,
  ) {
    super(
      `Crawl job ${jobId} must be ${expectedStatus}, but is ${actualStatus}`,
    );
    this.name = 'CrawlJobStateConflictError';
  }
}
