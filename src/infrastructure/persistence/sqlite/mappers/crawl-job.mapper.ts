import {
  crawlJobRecordSchema,
  type CrawlJobRecord,
} from '../../../../domain/persistence/crawl-job-record.schema.js';
import {
  crawlJobRowSchema,
  type CrawlJobRow,
} from '../schemas/crawl-job-row.schema.js';

export class CrawlJobMapper {
  toDomain(value: unknown): CrawlJobRecord {
    const row: CrawlJobRow = crawlJobRowSchema.parse(value);

    return crawlJobRecordSchema.parse({
      id: row.id,
      runId: row.run_id,
      rowNumber: row.row_number,
      rawUrl: row.raw_url,
      normalizedUrl: row.normalized_url,
      urlHash: row.url_hash,
      status: row.status,
      attempts: row.attempts,
      lastErrorCode: row.last_error_code,
      lastErrorMessage: row.last_error_message,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    });
  }
}
