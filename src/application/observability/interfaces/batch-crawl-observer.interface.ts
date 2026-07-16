import type { BatchCrawlEvent } from '../schemas/batch-crawl-event.schema.js';

export interface BatchCrawlObserver {
  observe(event: BatchCrawlEvent): void;
}
