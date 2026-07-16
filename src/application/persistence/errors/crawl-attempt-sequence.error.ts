export class CrawlAttemptSequenceError extends Error {
  constructor(jobId: string, expected: number, received: number) {
    super(
      `Crawl job ${jobId} expected attempt ${expected}, but received ${received}`,
    );
    this.name = 'CrawlAttemptSequenceError';
  }
}
