import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

import type { Page } from 'playwright';

import type { PageInspection } from './page-inspection.schema.js';

export class InspectionArtifactWriter {
  constructor(private readonly rootDirectory = resolve('data/debug')) {}

  async write(label: string, page: Page, inspection: PageInspection): Promise<string> {
    const outputDirectory = resolve(this.rootDirectory, label);
    const reportPath = resolve(outputDirectory, 'page-inspection.json');

    await mkdir(outputDirectory, { recursive: true });
    await Promise.all([
      page.screenshot({ path: resolve(outputDirectory, 'page.png'), fullPage: true }),
      writeFile(resolve(outputDirectory, 'page.html'), await page.content(), 'utf8'),
      writeFile(reportPath, `${JSON.stringify(inspection, null, 2)}\n`, 'utf8'),
    ]);

    return reportPath;
  }
}
