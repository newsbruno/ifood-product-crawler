export class CrawlJobNotFoundError extends Error {
  constructor(runId: string, jobId: string) {
    super(`Crawl job ${jobId} was not found in run ${runId}`);
    this.name = 'CrawlJobNotFoundError';
  }
}
