import { PlaywrightBrowserManager } from '../infrastructure/playwright/playwright-browser-manager.js';
import { browserManagerOptionsFromEnv } from '../infrastructure/playwright/browser-manager-options-from-env.js';
import { PageInspector } from '../inspection/page-inspector.js';
import { inspectUrlArgumentsSchema } from './schemas/inspect-url-arguments.schema.js';

const argumentsResult = inspectUrlArgumentsSchema.safeParse({
  url: process.argv[2],
  label: process.argv[3] ?? 'sample',
  browserName: process.argv[4] ?? 'firefox',
});

if (!argumentsResult.success) {
  throw new Error('Usage: npm run inspect:url -- <url> [label] [firefox|chromium]');
}

const browserManager = new PlaywrightBrowserManager(
  argumentsResult.data.browserName,
  browserManagerOptionsFromEnv(),
);

try {
  const pageInspector = new PageInspector(browserManager);
  const { inspection, reportPath } = await pageInspector.inspect(
    argumentsResult.data.url,
    argumentsResult.data.label,
  );

  process.stdout.write(`${JSON.stringify(inspection, null, 2)}\n`);
  process.stdout.write(`Inspection saved to ${reportPath}\n`);
} finally {
  await browserManager.close();
}
