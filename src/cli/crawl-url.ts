import { CrawlProductFromUrl } from '../application/crawl-product-from-url.js';
import { ProductCrawlRunner } from '../application/product-crawl-runner.js';
import { blockStrategyFromEnv } from './factories/block-strategy-from-env.js';
import { retryPolicyOptionsFromEnv } from './factories/retry-policy-options-from-env.js';
import { defaultRetryDelayOptions } from '../application/resilience/retry-delay-options.schema.js';
import { ExponentialRetryDelayPolicy } from '../application/resilience/exponential-retry-delay-policy.js';
import { ConservativeRunTrafficController } from '../application/resilience/controllers/conservative-run-traffic.controller.js';
import { PassthroughRunTrafficController } from '../application/resilience/controllers/passthrough-run-traffic.controller.js';
import { defaultRunTrafficProtectionOptions } from '../application/resilience/run-traffic-protection-options.schema.js';
import { SelectiveRetryPolicy } from '../application/resilience/selective-retry-policy.js';
import { IfoodProductExtractorFactory } from '../infrastructure/ifood/ifood-product-extractor-factory.js';
import { IfoodProductPageErrorClassifier } from '../infrastructure/ifood/ifood-product-page-error-classifier.js';
import { PlaywrightBrowserManager } from '../infrastructure/playwright/playwright-browser-manager.js';
import { browserManagerOptionsFromEnv } from '../infrastructure/playwright/browser-manager-options-from-env.js';
import { gatewayOptionsFromEnv } from '../infrastructure/playwright/gateway-options-from-env.js';
import { PlaywrightProductPageGateway } from '../infrastructure/playwright/playwright-product-page-gateway.js';
import { SlidingWindowStartRateLimiter } from '../infrastructure/scheduling/sliding-window-start-rate-limiter.js';
import { PerformanceMonotonicClock } from '../infrastructure/timing/performance-monotonic-clock.js';
import { MathRandomSource } from '../infrastructure/timing/math-random-source.js';
import { SystemEpochClock } from '../infrastructure/timing/system-epoch-clock.js';
import { SystemSleeper } from '../infrastructure/timing/system-sleeper.js';
import { crawlUrlArgumentsSchema } from './schemas/crawl-url-arguments.schema.js';

const argumentsResult = crawlUrlArgumentsSchema.safeParse({
  url: process.argv[2],
  browserName: process.argv[3] ?? 'firefox',
});

if (!argumentsResult.success) {
  throw new Error('Usage: npm run crawl:url -- <url> [firefox|chromium]');
}

const browserManager = new PlaywrightBrowserManager(
  argumentsResult.data.browserName,
  browserManagerOptionsFromEnv(),
);

try {
  const pageGateway = new PlaywrightProductPageGateway(browserManager, {
    options: gatewayOptionsFromEnv(),
  });
  const responseExtractor = new IfoodProductExtractorFactory().create();
  const crawler = new CrawlProductFromUrl(
    pageGateway,
    responseExtractor,
    new IfoodProductPageErrorClassifier(),
  );
  const rateLimiter = new SlidingWindowStartRateLimiter({
    maxStarts: 1,
    intervalMs: 1000,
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
  const runner = new ProductCrawlRunner(
    crawler,
    new PerformanceMonotonicClock(),
    new SelectiveRetryPolicy(retryPolicyOptionsFromEnv()),
    trafficController,
    new ExponentialRetryDelayPolicy(
      defaultRetryDelayOptions,
      new MathRandomSource(),
      new SystemEpochClock(),
    ),
    new SystemSleeper(),
  );
  const execution = await runner.execute(argumentsResult.data.url);

  process.stdout.write(`${JSON.stringify(execution, null, 2)}\n`);
} finally {
  await browserManager.close();
}
