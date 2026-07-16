import type { ExecutePersistedCrawlWorkflowResult } from '../../application/persistence/schemas/execute-persisted-crawl-workflow-result.schema.js';
import type { ExportCrawlRunReportResult } from '../../application/reporting/schemas/export-crawl-run-report-result.schema.js';
import {
  persistedCrawlOutputSchema,
  type PersistedCrawlOutput,
} from '../schemas/persisted-crawl-output.schema.js';

export class PersistedCrawlOutputMapper {
  map(
    result: ExecutePersistedCrawlWorkflowResult,
    databasePath: string,
    artifacts: ExportCrawlRunReportResult | null = null,
  ): PersistedCrawlOutput {
    const { run } = result.execution;

    return persistedCrawlOutputSchema.parse({
      mode: result.mode,
      runId: run.id,
      databasePath,
      status: run.status,
      totalUrls: run.totalUrls,
      successes: run.successes,
      failures: run.failures,
      successRate:
        run.totalUrls === 0 ? 0 : (run.successes / run.totalUrls) * 100,
      claimedJobs: result.execution.claimedJobs,
      completedJobs: result.execution.completedJobs,
      recoveredJobs:
        result.mode === 'resume' ? result.recovery.recoveredJobs.length : 0,
      sourceFile:
        result.mode === 'create' ? result.preparation.input.sourceFile : null,
      artifacts,
    });
  }
}
