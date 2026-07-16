import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

import type { CrawlErrorCode } from '../../../domain/classified-error.schema.js';
import type {
  FailureEvidenceCapture,
  FailureEvidenceRecorder,
} from '../../../application/observability/interfaces/failure-evidence-recorder.interface.js';

const defaultSelectedErrorCodes = new Set<CrawlErrorCode>([
  'BLOCKED',
  'RATE_LIMITED',
  'SERVER_ERROR',
  'TIMEOUT',
  'UNAVAILABLE',
  'PARSE_ERROR',
]);

export class FileSystemFailureEvidenceRecorderAdapter
  implements FailureEvidenceRecorder
{
  private readonly capturedKeys = new Set<string>();

  constructor(
    private readonly outputDirectory = 'evidence/errors',
    private readonly maximumCaptures = 20,
    private readonly selectedErrorCodes = defaultSelectedErrorCodes,
  ) {}

  async capture(input: FailureEvidenceCapture): Promise<void> {
    if (!this.selectedErrorCodes.has(input.errorCode)) {
      return;
    }
    const key = this.createKey(input.requestedUrl, input.errorCode);
    if (
      this.capturedKeys.has(key) ||
      this.capturedKeys.size >= this.maximumCaptures
    ) {
      return;
    }
    this.capturedKeys.add(key);

    try {
      const directory = resolve(this.outputDirectory);
      await mkdir(directory, { recursive: true });
      const [htmlResult, screenshotResult] = await Promise.allSettled([
        input.source.readHtml(),
        input.source.takeScreenshot(),
      ]);
      const htmlPath = resolve(directory, `${key}.html`);
      const screenshotPath = resolve(directory, `${key}.png`);
      const metadataPath = resolve(directory, `${key}.json`);
      if (htmlResult.status === 'fulfilled') {
        await writeFile(htmlPath, this.redactHtml(htmlResult.value), 'utf8');
      }
      if (screenshotResult.status === 'fulfilled') {
        await writeFile(screenshotPath, screenshotResult.value);
      }
      await writeFile(
        metadataPath,
        `${JSON.stringify(
          {
            requested_url: input.requestedUrl,
            final_url: input.finalUrl,
            error_code: input.errorCode,
            observed_at: input.observedAt,
            html_path:
              htmlResult.status === 'fulfilled' ? htmlPath : null,
            screenshot_path:
              screenshotResult.status === 'fulfilled' ? screenshotPath : null,
          },
          null,
          2,
        )}\n`,
        'utf8',
      );
    } catch {
      this.capturedKeys.delete(key);
    }
  }

  private createKey(url: string, errorCode: CrawlErrorCode): string {
    const hash = createHash('sha256').update(url).digest('hex').slice(0, 16);
    return `${hash}-${errorCode.toLowerCase()}`;
  }

  private redactHtml(html: string): string {
    return html
      .replaceAll(/(authorization["']?\s*[:=]\s*["'])[^"']+/gi, '$1[REDACTED]')
      .replaceAll(/(access_token|refresh_token|cookie)(["']?\s*[:=]\s*["'])[^"']+/gi, '$1$2[REDACTED]')
      .replaceAll(/Bearer\s+[A-Za-z0-9._~+\/-]+=*/gi, 'Bearer [REDACTED]');
  }
}
