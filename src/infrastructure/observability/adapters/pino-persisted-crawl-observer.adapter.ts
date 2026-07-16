import { once } from 'node:events';
import { resolve } from 'node:path';

import pino, { type Logger } from 'pino';

import type { CloseablePersistedCrawlObserver } from '../../../application/observability/interfaces/closeable-persisted-crawl-observer.interface.js';
import {
  persistedCrawlEventSchema,
  type PersistedCrawlEvent,
} from '../../../application/observability/schemas/persisted-crawl-event.schema.js';

export class PinoPersistedCrawlObserverAdapter
  implements CloseablePersistedCrawlObserver
{
  private readonly destination: ReturnType<typeof pino.destination>;
  private readonly logger: Logger;
  private closed = false;

  constructor(logPath = 'evidence/execution.log', level = 'info') {
    this.destination = pino.destination({
      dest: resolve(logPath),
      mkdir: true,
      sync: false,
    });
    this.logger = pino(
      {
        level,
        base: null,
        timestamp: pino.stdTimeFunctions.isoTime,
      },
      this.destination,
    );
  }

  observe(event: PersistedCrawlEvent): void {
    this.logger.info(persistedCrawlEventSchema.parse(event));
  }

  async close(): Promise<void> {
    if (this.closed) {
      return;
    }
    this.closed = true;
    await new Promise<void>((resolveFlush, reject) => {
      this.logger.flush((error) => {
        if (error === null || error === undefined) {
          resolveFlush();
          return;
        }
        reject(error);
      });
    });
    this.destination.end();
    await once(this.destination, 'close');
  }
}
