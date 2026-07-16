export type PersistedCrawlRunStatus = 'completed' | 'blocked' | 'stopped';

export interface PersistedCrawlRunOutcome {
  status: PersistedCrawlRunStatus;
  runId: string;
}
