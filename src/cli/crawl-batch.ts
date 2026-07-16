import { CrawlProductFromUrl } from '../application/crawl-product-from-url.js';
import { ProductCrawlRunner } from '../application/product-crawl-runner.js';
import { formatExecutionSummaryText } from '../application/reporting/format-execution-summary-text.js';
import { defaultRetryDelayOptions } from '../application/resilience/retry-delay-options.schema.js';
import { ExponentialRetryDelayPolicy } from '../application/resilience/exponential-retry-delay-policy.js';
import { ConservativeRunTrafficController } from '../application/resilience/controllers/conservative-run-traffic.controller.js';
import { PassthroughRunTrafficController } from '../application/resilience/controllers/passthrough-run-traffic.controller.js';
import { defaultRunTrafficProtectionOptions } from '../application/resilience/run-traffic-protection-options.schema.js';
import { SelectiveRetryPolicy } from '../application/resilience/selective-retry-policy.js';
import { CrawlProductsFromInput } from '../application/crawl-products-from-input.js';
import { IfoodProductExtractorFactory } from '../infrastructure/ifood/ifood-product-extractor-factory.js';
import { IfoodProductPageErrorClassifier } from '../infrastructure/ifood/ifood-product-page-error-classifier.js';
import { XlsxUrlInputReader } from '../infrastructure/input/xlsx-url-input-reader.js';
import { TerminalProgressBatchCrawlObserverAdapter } from '../infrastructure/observability/adapters/terminal-progress-batch-crawl-observer.adapter.js';
import { PlaywrightBrowserManager } from '../infrastructure/playwright/playwright-browser-manager.js';
import { browserManagerOptionsFromEnv } from '../infrastructure/playwright/browser-manager-options-from-env.js';
import { gatewayOptionsFromEnv } from '../infrastructure/playwright/gateway-options-from-env.js';
import { PlaywrightProductPageGateway } from '../infrastructure/playwright/playwright-product-page-gateway.js';
import { LocalTaskScheduler } from '../infrastructure/scheduling/local-task-scheduler.js';
import { SlidingWindowStartRateLimiter } from '../infrastructure/scheduling/sliding-window-start-rate-limiter.js';
import { PerformanceMonotonicClock } from '../infrastructure/timing/performance-monotonic-clock.js';
import { MathRandomSource } from '../infrastructure/timing/math-random-source.js';
import { SystemEpochClock } from '../infrastructure/timing/system-epoch-clock.js';
import { SystemSleeper } from '../infrastructure/timing/system-sleeper.js';
import { blockStrategyFromEnv } from './factories/block-strategy-from-env.js';
import { retryPolicyOptionsFromEnv } from './factories/retry-policy-options-from-env.js';
import { crawlBatchArgumentsSchema } from './schemas/crawl-batch-arguments.schema.js';

const argumentsResult = crawlBatchArgumentsSchema.safeParse({
  filePath: process.argv[2],
  limit: process.argv[3] ?? '5',
  browserName: process.argv[4] ?? 'firefox',
  concurrency: process.argv[5] ?? '1',
  maxStarts: process.argv[6] ?? '1',
  intervalMs: process.argv[7] ?? '1000',
});

if (!argumentsResult.success) {
  throw new Error(
    'Usage: npm run crawl:batch -- <xlsx-file> [limit] [firefox|chromium] [concurrency] [max-starts] [interval-ms]',
  );
}

const browserManager = new PlaywrightBrowserManager(
  argumentsResult.data.browserName,
  browserManagerOptionsFromEnv(),
);
const progressObserver = new TerminalProgressBatchCrawlObserverAdapter();

try {
  const pageGateway = new PlaywrightProductPageGateway(browserManager, {
    options: gatewayOptionsFromEnv(),
  });
  const productCrawler = new CrawlProductFromUrl(
    pageGateway,
    new IfoodProductExtractorFactory().create(),
    new IfoodProductPageErrorClassifier(),
  );
  const rateLimiter = new SlidingWindowStartRateLimiter({
    maxStarts: argumentsResult.data.maxStarts,
    intervalMs: argumentsResult.data.intervalMs,
  });
  const trafficController =
    blockStrategyFromEnv() === 'continue'
      ? new PassthroughRunTrafficController(rateLimiter)
      : new ConservativeRunTrafficController(
          defaultRunTrafficProtectionOptions,
          rateLimiter,
          new SystemSleeper(),
          new SystemEpochClock(),
        );
  const taskScheduler = new LocalTaskScheduler({
    concurrency: argumentsResult.data.concurrency,
  });
  const batchCrawler = new CrawlProductsFromInput(
    new XlsxUrlInputReader(),
    new ProductCrawlRunner(
      productCrawler,
      new PerformanceMonotonicClock(),
      new SelectiveRetryPolicy(retryPolicyOptionsFromEnv()),
      trafficController,
      new ExponentialRetryDelayPolicy(
        defaultRetryDelayOptions,
        new MathRandomSource(),
        new SystemEpochClock(),
      ),
      new SystemSleeper(),
    ),
    taskScheduler,
    progressObserver,
  );
  const report = await batchCrawler.execute(argumentsResult.data.filePath, {
    limit: argumentsResult.data.limit,
  });

  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  process.stdout.write(
    `\n${formatExecutionSummaryText({
      totalInput: report.selectedRows,
      totalProcessed: report.processedRows,
      extracted: report.successes,
      unavailable: report.unavailable,
      blocked: report.blocked,
      otherErrors: report.failures - report.unavailable - report.blocked,
      pending: report.selectedRows - report.processedRows,
      elapsedMs: report.elapsedMs,
      status: 'completed',
    })}`,
  );
} finally {
  await progressObserver.close();
  await browserManager.close();
}
