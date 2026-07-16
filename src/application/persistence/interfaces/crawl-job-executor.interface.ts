import type { ExecutePersistedCrawlJobInput } from '../schemas/execute-persisted-crawl-job-input.schema.js';
import type { ExecutePersistedCrawlJobResult } from '../schemas/execute-persisted-crawl-job-result.schema.js';

export interface CrawlJobExecutor {
  execute(
    input: ExecutePersistedCrawlJobInput,
  ): Promise<ExecutePersistedCrawlJobResult>;
}
