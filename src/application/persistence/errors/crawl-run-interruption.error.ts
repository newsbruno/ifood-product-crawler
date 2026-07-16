export class CrawlRunInterruptionError extends Error {
  constructor(runId: string, reason: string) {
    super(`Crawl run ${runId} cannot be interrupted: ${reason}`);
    this.name = 'CrawlRunInterruptionError';
  }
}
