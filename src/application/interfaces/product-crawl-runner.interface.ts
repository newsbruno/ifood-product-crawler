import type { ProductCrawlExecution } from '../../domain/product-crawl-execution.schema.js';
import type { ProductCrawlRunnerOptions } from './product-crawl-runner-options.interface.js';

export interface ProductCrawlRunner {
  execute(
    url: string,
    options?: ProductCrawlRunnerOptions,
  ): Promise<ProductCrawlExecution>;
}
