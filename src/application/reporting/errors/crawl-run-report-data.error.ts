export class CrawlRunReportDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CrawlRunReportDataError';
  }
}
