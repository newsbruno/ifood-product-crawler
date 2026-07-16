import {
  crawlAttemptRecordSchema,
  type CrawlAttemptRecord,
} from '../../../../domain/persistence/crawl-attempt-record.schema.js';
import {
  crawlAttemptRowSchema,
  type CrawlAttemptRow,
} from '../schemas/crawl-attempt-row.schema.js';

export class CrawlAttemptMapper {
  toDomain(value: unknown): CrawlAttemptRecord {
    const row: CrawlAttemptRow = crawlAttemptRowSchema.parse(value);
    const retryDelay =
      row.retry_delay_ms === null || row.retry_delay_source === null
        ? null
        : {
            durationMs: row.retry_delay_ms,
            source: row.retry_delay_source,
          };

    return crawlAttemptRecordSchema.parse({
      id: row.id,
      jobId: row.job_id,
      attemptNumber: row.attempt_number,
      startedAt: row.started_at,
      finishedAt: row.finished_at,
      durationMs: row.duration_ms,
      retryDelay,
      diagnostics: {
        requestedUrl: row.requested_url,
        finalUrl: row.final_url,
        documentStatus: row.document_status,
        itemResponseStatus: row.item_response_status,
        itemResponseState: row.item_response_state,
        retryAfter: row.retry_after,
      },
      outcomeKind: row.outcome_kind,
      errorCode: row.error_code,
      errorMessage: row.error_message,
      retryDecisionReason: row.retry_decision,
      createdAt: row.created_at,
    });
  }
}
