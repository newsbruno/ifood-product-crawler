export class CrawlRunNotFoundError extends Error {
  constructor(runId: string) {
    super(`Crawl run ${runId} was not found`);
    this.name = 'CrawlRunNotFoundError';
  }
}
