import type { ProductCrawlAttemptObserver } from './product-crawl-attempt-observer.interface.js';

export interface ProductCrawlRunnerOptions {
  initialAttemptNumber?: number;
  attemptObserver?: ProductCrawlAttemptObserver;
}
