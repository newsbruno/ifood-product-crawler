import type { PersistedCrawlObserver } from './interfaces/persisted-crawl-observer.interface.js';

export class NoopPersistedCrawlObserver implements PersistedCrawlObserver {
  observe(): void {}
}
