import type { UrlInputReport } from '../schemas/url-input-report.schema.js';

export interface UrlInputReader {
  read(filePath: string): Promise<UrlInputReport>;
}
