import type { CrawlRunRecord } from '../../../domain/persistence/crawl-run-record.schema.js';
import type { InterruptCrawlRunInput } from '../schemas/interrupt-crawl-run-input.schema.js';

export interface CrawlRunInterrupter {
  interruptRun(input: InterruptCrawlRunInput): CrawlRunRecord;
}
