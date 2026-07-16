import type { PreparePersistedCrawlRunInput } from '../schemas/prepare-persisted-crawl-run-input.schema.js';
import type { PreparePersistedCrawlRunResult } from '../schemas/prepare-persisted-crawl-run-result.schema.js';

export interface PersistedCrawlRunPreparer {
  execute(
    input: PreparePersistedCrawlRunInput,
  ): Promise<PreparePersistedCrawlRunResult>;
}
