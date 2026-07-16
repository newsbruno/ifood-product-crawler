export class CrawlJobFinalizationError extends Error {
  constructor(jobId: string, reason: string) {
    super(`Crawl job ${jobId} cannot be finalized: ${reason}`);
    this.name = 'CrawlJobFinalizationError';
  }
}
