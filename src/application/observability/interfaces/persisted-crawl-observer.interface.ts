import type { PersistedCrawlEvent } from '../schemas/persisted-crawl-event.schema.js';

export interface PersistedCrawlObserver {
  observe(event: PersistedCrawlEvent): void;
}
