import {
  crawlRunRecordSchema,
  type CrawlRunRecord,
} from '../../../../domain/persistence/crawl-run-record.schema.js';
import {
  crawlRunRowSchema,
  type CrawlRunRow,
} from '../schemas/crawl-run-row.schema.js';

export class CrawlRunMapper {
  toDomain(value: unknown): CrawlRunRecord {
    const row: CrawlRunRow = crawlRunRowSchema.parse(value);

    return crawlRunRecordSchema.parse({
      id: row.id,
      startedAt: row.started_at,
      finishedAt: row.finished_at,
      inputFile: row.input_file,
      totalUrls: row.total_urls,
      successes: row.successes,
      failures: row.failures,
      status: row.status,
    });
  }
}
