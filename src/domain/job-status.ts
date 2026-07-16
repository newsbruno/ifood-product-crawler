export const jobStatuses = [
  'pending',
  'processing',
  'success',
  'failed_retryable',
  'failed_permanent',
] as const;

export type JobStatus = (typeof jobStatuses)[number];

export type CrawlJob = {
  id: string;
  runId: string;
  url: string;
  status: JobStatus;
  attempts: number;
};
