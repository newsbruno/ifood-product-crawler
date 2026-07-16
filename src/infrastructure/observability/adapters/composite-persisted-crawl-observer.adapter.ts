import type { CloseablePersistedCrawlObserver } from '../../../application/observability/interfaces/closeable-persisted-crawl-observer.interface.js';
import type { PersistedCrawlEvent } from '../../../application/observability/schemas/persisted-crawl-event.schema.js';

export class CompositePersistedCrawlObserverAdapter
  implements CloseablePersistedCrawlObserver
{
  constructor(
    private readonly observers: CloseablePersistedCrawlObserver[],
  ) {}

  observe(event: PersistedCrawlEvent): void {
    for (const observer of this.observers) {
      observer.observe(event);
    }
  }

  async close(): Promise<void> {
    await Promise.all(this.observers.map((observer) => observer.close()));
  }
}
