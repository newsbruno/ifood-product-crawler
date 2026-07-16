import type { CrawlErrorCode } from '../../../domain/classified-error.schema.js';

export interface FailureEvidenceSource {
  readHtml(): Promise<string>;
  takeScreenshot(): Promise<Uint8Array>;
}

export interface FailureEvidenceCapture {
  requestedUrl: string;
  finalUrl: string | null;
  errorCode: CrawlErrorCode;
  observedAt: string;
  source: FailureEvidenceSource;
}

export interface FailureEvidenceRecorder {
  capture(input: FailureEvidenceCapture): Promise<void>;
}
