import type { ProductCrawlAttempt } from '../../domain/product-crawl-attempt.schema.js';

export interface ProductCrawlAttemptObserver {
  observe(attempt: ProductCrawlAttempt): Promise<void> | void;
}
