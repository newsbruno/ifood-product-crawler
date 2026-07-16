import type { BatchCrawlObserver } from './batch-crawl-observer.interface.js';

export interface CloseableBatchCrawlObserver extends BatchCrawlObserver {
  close(): Promise<void>;
}
