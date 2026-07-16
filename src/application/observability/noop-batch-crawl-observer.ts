import type { BatchCrawlObserver } from './interfaces/batch-crawl-observer.interface.js';

export class NoopBatchCrawlObserver implements BatchCrawlObserver {
  observe(): void {}
}
