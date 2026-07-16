import type { CreateCrawlRunInput } from '../schemas/create-crawl-run-input.schema.js';
import type { CreateCrawlRunResult } from '../schemas/create-crawl-run-result.schema.js';
import type { ClaimNextCrawlJobInput } from '../schemas/claim-next-crawl-job-input.schema.js';
import type { ReleaseCrawlJobInput } from '../schemas/release-crawl-job-input.schema.js';
import type { RecordCrawlAttemptInput } from '../schemas/record-crawl-attempt-input.schema.js';
import type { FinalizeCrawlJobInput } from '../schemas/finalize-crawl-job-input.schema.js';
import type { FinalizeCrawlJobResult } from '../schemas/finalize-crawl-job-result.schema.js';
import type { ResumeCrawlRunInput } from '../schemas/resume-crawl-run-input.schema.js';
import type { ResumeCrawlRunResult } from '../schemas/resume-crawl-run-result.schema.js';
import type { RecordFinalCrawlAttemptInput } from '../schemas/record-final-crawl-attempt-input.schema.js';
import type { CrawlAttemptRecord } from '../../../domain/persistence/crawl-attempt-record.schema.js';
import type { CrawlJobRecord } from '../../../domain/persistence/crawl-job-record.schema.js';
import type { CrawlProductRecord } from '../../../domain/persistence/crawl-product-record.schema.js';
import type { CrawlRunRecord } from '../../../domain/persistence/crawl-run-record.schema.js';
import type { InputRowRecord } from '../../../domain/persistence/input-row-record.schema.js';
import type { CrawlRunInterrupter } from './crawl-run-interrupter.interface.js';

export interface CrawlerStore extends CrawlRunInterrupter {
  createRun(input: CreateCrawlRunInput): CreateCrawlRunResult;
  claimNextJob(input: ClaimNextCrawlJobInput): CrawlJobRecord | null;
  releaseJob(input: ReleaseCrawlJobInput): CrawlJobRecord;
  recordAttempt(input: RecordCrawlAttemptInput): CrawlAttemptRecord;
  recordFinalAttempt(
    input: RecordFinalCrawlAttemptInput,
  ): FinalizeCrawlJobResult;
  finalizeJob(input: FinalizeCrawlJobInput): FinalizeCrawlJobResult;
  resumeRun(input: ResumeCrawlRunInput): ResumeCrawlRunResult;
  findRunById(runId: string): CrawlRunRecord | null;
  findJobById(runId: string, jobId: string): CrawlJobRecord | null;
  findProductByJobId(runId: string, jobId: string): CrawlProductRecord | null;
  listAttemptsByJobId(runId: string, jobId: string): CrawlAttemptRecord[];
  listJobsByRunId(runId: string): CrawlJobRecord[];
  listInputRowsByRunId(runId: string): InputRowRecord[];
}
