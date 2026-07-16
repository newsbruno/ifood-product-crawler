export class CrawlAttemptNotFoundError extends Error {
  constructor(attemptId: string) {
    super(`Crawl attempt ${attemptId} was not found`);
    this.name = 'CrawlAttemptNotFoundError';
  }
}
