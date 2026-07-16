export class CrawlRunPreparationError extends Error {
  constructor(reason: string) {
    super(`Crawl run cannot be prepared: ${reason}`);
    this.name = 'CrawlRunPreparationError';
  }
}
