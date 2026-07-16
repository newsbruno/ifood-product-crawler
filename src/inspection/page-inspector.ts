import { PlaywrightBrowserManager } from '../infrastructure/playwright/playwright-browser-manager.js';
import { InspectionArtifactWriter } from './inspection-artifact-writer.js';
import { NetworkRecorder } from './network-recorder.js';
import { pageInspectionSchema, type PageInspection } from './page-inspection.schema.js';
import { PageSignalReader } from './page-signal-reader.js';

type PageInspectorOptions = {
  navigationTimeoutMs: number;
  signalWaitMs: number;
};

const defaultOptions: PageInspectorOptions = {
  navigationTimeoutMs: 30_000,
  signalWaitMs: 5_000,
};

export class PageInspector {
  constructor(
    private readonly browserManager: PlaywrightBrowserManager,
    private readonly signalReader = new PageSignalReader(),
    private readonly artifactWriter = new InspectionArtifactWriter(),
    private readonly options = defaultOptions,
  ) {}

  async inspect(
    url: string,
    label: string,
  ): Promise<{ inspection: PageInspection; reportPath: string }> {
    const browser = await this.browserManager.getBrowser();
    const context = await browser.newContext({
      locale: 'pt-BR',
      viewport: { width: 1440, height: 1200 },
    });
    const page = await context.newPage();
    const networkRecorder = new NetworkRecorder();
    networkRecorder.attach(page);

    try {
      const response = await page.goto(url, {
        waitUntil: 'domcontentloaded',
        timeout: this.options.navigationTimeoutMs,
      });
      await page.waitForTimeout(this.options.signalWaitMs);

      const inspection = pageInspectionSchema.parse({
        inspectedAt: new Date().toISOString(),
        browserName: this.browserManager.getName(),
        requestedUrl: url,
        finalUrl: page.url(),
        httpStatus: response?.status() ?? null,
        contentType: response?.headers()['content-type'] ?? null,
        ...(await this.signalReader.read(page)),
        requestFailures: networkRecorder.getFailures(),
        relevantResponses: networkRecorder.getResponses(),
      });
      const reportPath = await this.artifactWriter.write(label, page, inspection);

      return { inspection, reportPath };
    } finally {
      await context.close();
    }
  }
}
