import type { InputUrlRecord } from '../../domain/input-url-record.schema.js';
import type { EpochClock } from '../interfaces/epoch-clock.interface.js';
import type { IdentifierGenerator } from '../interfaces/identifier-generator.interface.js';
import type { StringHasher } from '../interfaces/string-hasher.interface.js';
import type { UrlInputReader } from '../interfaces/url-input-reader.interface.js';
import { CrawlRunPreparationError } from './errors/crawl-run-preparation.error.js';
import type { CrawlerStore } from './interfaces/crawler-store.interface.js';
import type { PersistedCrawlRunPreparer } from './interfaces/persisted-crawl-run-preparer.interface.js';
import {
  createCrawlRunInputSchema,
  type CreateCrawlRunInput,
} from './schemas/create-crawl-run-input.schema.js';
import {
  preparePersistedCrawlRunInputSchema,
  type PreparePersistedCrawlRunInput,
} from './schemas/prepare-persisted-crawl-run-input.schema.js';
import {
  preparePersistedCrawlRunResultSchema,
  type PreparePersistedCrawlRunResult,
} from './schemas/prepare-persisted-crawl-run-result.schema.js';

type PreparedJob = CreateCrawlRunInput['jobs'][number];
type PreparedInputRow = CreateCrawlRunInput['inputRows'][number];

export class PreparePersistedCrawlRun implements PersistedCrawlRunPreparer {
  constructor(
    private readonly inputReader: UrlInputReader,
    private readonly store: CrawlerStore,
    private readonly clock: EpochClock,
    private readonly identifierGenerator: IdentifierGenerator,
    private readonly hasher: StringHasher,
  ) {}

  async execute(
    input: PreparePersistedCrawlRunInput,
  ): Promise<PreparePersistedCrawlRunResult> {
    const validatedInput = preparePersistedCrawlRunInputSchema.parse(input);
    const report = await this.inputReader.read(validatedInput.filePath);
    const runInput = this.createRunInput(report.sourceFile, report.records);
    const persistence = this.store.createRun(runInput);

    return preparePersistedCrawlRunResultSchema.parse({
      input: report,
      persistence,
    });
  }

  private createRunInput(
    inputFile: string,
    records: InputUrlRecord[],
  ): CreateCrawlRunInput {
    const runId = this.identifierGenerator.generate();
    const startedAt = new Date(this.clock.now()).toISOString();
    const jobs: PreparedJob[] = [];
    const inputRows: PreparedInputRow[] = [];
    const jobIdsByPrimaryRow = new Map<number, string>();

    records.forEach((record) => {
      const jobId = this.resolveJobId(record, jobs, jobIdsByPrimaryRow);
      inputRows.push({
        rowNumber: record.rowNumber,
        rawUrl: record.rawValue,
        normalizedUrl: record.normalizedUrl,
        jobId,
        duplicateOfRowNumber: record.duplicateOfRowNumber,
      });
    });

    return createCrawlRunInputSchema.parse({
      id: runId,
      inputFile,
      startedAt,
      totalUrls: inputRows.length,
      jobs,
      inputRows,
    });
  }

  private resolveJobId(
    record: InputUrlRecord,
    jobs: PreparedJob[],
    jobIdsByPrimaryRow: Map<number, string>,
  ): string {
    if (record.status === 'valid' && record.duplicateOfRowNumber !== null) {
      const existingJobId = jobIdsByPrimaryRow.get(
        record.duplicateOfRowNumber,
      );
      if (existingJobId === undefined) {
        throw new CrawlRunPreparationError(
          `duplicate row ${record.rowNumber} references an unknown primary row`,
        );
      }
      return existingJobId;
    }

    const jobId = this.identifierGenerator.generate();
    jobs.push(this.createJob(jobId, record));
    jobIdsByPrimaryRow.set(record.rowNumber, jobId);
    return jobId;
  }

  private createJob(jobId: string, record: InputUrlRecord): PreparedJob {
    if (record.status === 'invalid') {
      return {
        id: jobId,
        rowNumber: record.rowNumber,
        rawUrl: record.rawValue,
        normalizedUrl: null,
        urlHash: this.hasher.hash(
          `invalid:${record.rowNumber}:${record.rawValue}`,
        ),
        status: 'failed_permanent',
        lastErrorCode: 'INVALID_URL',
        lastErrorMessage: record.errorMessage,
      };
    }

    return {
      id: jobId,
      rowNumber: record.rowNumber,
      rawUrl: record.rawValue,
      normalizedUrl: record.normalizedUrl,
      urlHash: this.hasher.hash(record.normalizedUrl),
      status: 'pending',
      lastErrorCode: null,
      lastErrorMessage: null,
    };
  }
}
