import type { ProductCrawlObservation } from '../../domain/product-crawl-observation.schema.js';

export interface ProductCrawler {
  execute(url: string): Promise<ProductCrawlObservation>;
}
