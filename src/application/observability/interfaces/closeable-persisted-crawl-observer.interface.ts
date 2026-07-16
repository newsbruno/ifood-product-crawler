import type { PersistedCrawlObserver } from './persisted-crawl-observer.interface.js';

export interface CloseablePersistedCrawlObserver
  extends PersistedCrawlObserver {
  close(): Promise<void>;
}
