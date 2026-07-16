import {
  crawlProductRecordSchema,
  type CrawlProductRecord,
} from '../../../../domain/persistence/crawl-product-record.schema.js';
import {
  crawlProductRowSchema,
  type CrawlProductRow,
} from '../schemas/crawl-product-row.schema.js';

export class CrawlProductMapper {
  toDomain(value: unknown): CrawlProductRecord {
    const row: CrawlProductRow = crawlProductRowSchema.parse(value);

    return crawlProductRecordSchema.parse({
      jobId: row.job_id,
      result: {
        title: row.title,
        normal_price: row.normal_price,
        discount_price: row.discount_price,
        product_url: row.product_url,
        image_url: row.image_url,
        status: row.status,
        error_message: row.error_message,
      },
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    });
  }
}
