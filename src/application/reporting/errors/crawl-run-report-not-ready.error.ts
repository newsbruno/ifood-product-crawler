export class CrawlRunReportNotReadyError extends Error {
  constructor(runId: string, status: string) {
    super(`Run ${runId} cannot be exported while its status is ${status}`);
    this.name = 'CrawlRunReportNotReadyError';
  }
}
