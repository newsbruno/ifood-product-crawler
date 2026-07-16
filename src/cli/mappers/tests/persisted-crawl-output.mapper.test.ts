import { describe, expect, it } from 'vitest';

import type { ExecutePersistedCrawlWorkflowResult } from '../../../application/persistence/schemas/execute-persisted-crawl-workflow-result.schema.js';
import { PersistedCrawlOutputMapper } from '../persisted-crawl-output.mapper.js';

const run = {
  id: '11111111-1111-4111-8111-111111111111',
  startedAt: '2026-07-13T12:00:00.000Z',
  finishedAt: '2026-07-13T12:10:00.000Z',
  inputFile: 'products.xlsx',
  totalUrls: 4,
  successes: 3,
  failures: 1,
  status: 'completed' as const,
};

describe('PersistedCrawlOutputMapper', () => {
  it('maps a resumed run to a concise terminal summary', () => {
    const result: ExecutePersistedCrawlWorkflowResult = {
      mode: 'resume',
      recovery: {
        run,
        recoveredJobs: [],
        pendingJobCount: 0,
      },
      execution: {
        run,
        concurrency: 2,
        claimedJobs: 0,
        completedJobs: 0,
        executions: [],
      },
    };

    expect(
      new PersistedCrawlOutputMapper().map(result, 'data/crawler.sqlite'),
    ).toEqual({
      mode: 'resume',
      runId: run.id,
      databasePath: 'data/crawler.sqlite',
      status: 'completed',
      totalUrls: 4,
      successes: 3,
      failures: 1,
      successRate: 75,
      claimedJobs: 0,
      completedJobs: 0,
      recoveredJobs: 0,
      sourceFile: null,
      artifacts: null,
    });
  });
});
