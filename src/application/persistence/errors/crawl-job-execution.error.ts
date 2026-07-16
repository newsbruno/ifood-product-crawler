export class CrawlJobExecutionError extends Error {
  constructor(jobId: string, reason: string) {
    super(`Crawl job ${jobId} cannot execute: ${reason}`);
    this.name = 'CrawlJobExecutionError';
  }
}
