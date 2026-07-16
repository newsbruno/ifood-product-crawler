import type { ExecutePersistedCrawlRunInput } from '../schemas/execute-persisted-crawl-run-input.schema.js';
import type { ExecutePersistedCrawlRunResult } from '../schemas/execute-persisted-crawl-run-result.schema.js';

export interface CrawlRunOrchestrator {
  execute(
    input: ExecutePersistedCrawlRunInput,
  ): Promise<ExecutePersistedCrawlRunResult>;
}
