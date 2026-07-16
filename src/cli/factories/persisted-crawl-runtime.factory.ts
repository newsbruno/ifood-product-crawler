import { CrawlProductFromUrl } from '../../application/crawl-product-from-url.js';
import { PersistedRunSignalController } from '../../application/persistence/controllers/persisted-run-signal.controller.js';
import { PersistedCrawlJobExecutor } from '../../application/persistence/persisted-crawl-job-executor.js';
import { PersistedCrawlRunOrchestrator } from '../../application/persistence/persisted-crawl-run-orchestrator.js';
import { CompositeRunExecutionLifecycle } from '../../application/persistence/controllers/composite-run-execution-lifecycle.js';
import { RunBlockGuard } from '../../application/persistence/controllers/run-block-guard.js';
import { PersistedCrawlWorkflow } from '../../application/persistence/persisted-crawl-workflow.js';
import { PreparePersistedCrawlRun } from '../../application/persistence/prepare-persisted-crawl-run.js';
import { ConservativeRunTrafficController } from '../../application/resilience/controllers/conservative-run-traffic.controller.js';
import { PassthroughRunTrafficController } from '../../application/resilience/controllers/passthrough-run-traffic.controller.js';
import { ExponentialRetryDelayPolicy } from '../../application/resilience/exponential-retry-delay-policy.js';
import { defaultRetryDelayOptions } from '../../application/resilience/retry-delay-options.schema.js';
import { blockStrategyFromEnv } from './block-strategy-from-env.js';
import { retryPolicyOptionsFromEnv } from './retry-policy-options-from-env.js';
import { defaultRunTrafficProtectionOptions } from '../../application/resilience/run-traffic-protection-options.schema.js';
import { SelectiveRetryPolicy } from '../../application/resilience/selective-retry-policy.js';
import { ProductCrawlRunner } from '../../application/product-crawl-runner.js';
import { BuildCrawlRunReport } from '../../application/reporting/build-crawl-run-report.js';
import { Sha256StringHasher } from '../../infrastructure/crypto/sha256-string-hasher.js';
import { RandomUuidGenerator } from '../../infrastructure/identifiers/random-uuid-generator.js';
import { IfoodProductExtractorFactory } from '../../infrastructure/ifood/ifood-product-extractor-factory.js';
import { IfoodProductPageErrorClassifier } from '../../infrastructure/ifood/ifood-product-page-error-classifier.js';
import { XlsxUrlInputReader } from '../../infrastructure/input/xlsx-url-input-reader.js';
import { LiveRunExportObserverAdapter } from '../../infrastructure/observability/adapters/live-run-export-observer.adapter.js';
import { PinoPersistedCrawlObserverAdapter } from '../../infrastructure/observability/adapters/pino-persisted-crawl-observer.adapter.js';
import { CompositePersistedCrawlObserverAdapter } from '../../infrastructure/observability/adapters/composite-persisted-crawl-observer.adapter.js';
import { TerminalProgressPersistedCrawlObserverAdapter } from '../../infrastructure/observability/adapters/terminal-progress-persisted-crawl-observer.adapter.js';
import { FileSystemFailureEvidenceRecorderAdapter } from '../../infrastructure/observability/adapters/file-system-failure-evidence-recorder.adapter.js';
import { IfoodFailureEvidenceSelector } from '../../infrastructure/observability/selectors/ifood-failure-evidence.selector.js';
import { SqliteCrawlerStoreAdapter } from '../../infrastructure/persistence/sqlite/adapters/sqlite-crawler-store.adapter.js';
import { PlaywrightBrowserManager } from '../../infrastructure/playwright/playwright-browser-manager.js';
import { browserManagerOptionsFromEnv } from '../../infrastructure/playwright/browser-manager-options-from-env.js';
import { gatewayOptionsFromEnv } from '../../infrastructure/playwright/gateway-options-from-env.js';
import { PlaywrightProductPageGateway } from '../../infrastructure/playwright/playwright-product-page-gateway.js';
import { NodeProcessSignalAdapter } from '../../infrastructure/process/adapters/node-process-signal.adapter.js';
import { StderrSignalControllerErrorHandlerAdapter } from '../../infrastructure/process/adapters/stderr-signal-controller-error-handler.adapter.js';
import { SlidingWindowStartRateLimiter } from '../../infrastructure/scheduling/sliding-window-start-rate-limiter.js';
import { MathRandomSource } from '../../infrastructure/timing/math-random-source.js';
import { PerformanceMonotonicClock } from '../../infrastructure/timing/performance-monotonic-clock.js';
import { SystemEpochClock } from '../../infrastructure/timing/system-epoch-clock.js';
import { SystemSleeper } from '../../infrastructure/timing/system-sleeper.js';
import { FileSystemCrawlRunReportExporterAdapter } from '../../infrastructure/reporting/adapters/file-system-crawl-run-report-exporter.adapter.js';
import type { PersistedCrawlRuntime } from '../interfaces/persisted-crawl-runtime.interface.js';
import type { PersistedCrawlArguments } from '../schemas/persisted-crawl-arguments.schema.js';
import { createSqliteMigrationRunner } from '../database/factories/sqlite-migration-runner.factory.js';

export function createPersistedCrawlRuntime(
  arguments_: PersistedCrawlArguments,
  migrationsPath = 'database/sqlite/migrations',
  logPath = 'evidence/execution.log',
  failureEvidenceDirectory = 'evidence/errors',
  outputDirectory = 'data/output',
): PersistedCrawlRuntime {
  const { database, runner: migrationRunner } = createSqliteMigrationRunner(
    arguments_.databasePath,
    migrationsPath,
  );
  migrationRunner.migrate();

  const epochClock = new SystemEpochClock();
  const browserManager = new PlaywrightBrowserManager(
    arguments_.browserName,
    browserManagerOptionsFromEnv(),
  );
  const store = new SqliteCrawlerStoreAdapter(database);
  const reportBuilder = new BuildCrawlRunReport(store);
  const reportExporter = new FileSystemCrawlRunReportExporterAdapter();
  const observer = new CompositePersistedCrawlObserverAdapter([
    new PinoPersistedCrawlObserverAdapter(logPath),
    new TerminalProgressPersistedCrawlObserverAdapter(),
    new LiveRunExportObserverAdapter(
      reportBuilder,
      reportExporter,
      outputDirectory,
      epochClock,
      15_000,
      (error) => {
        const message = error instanceof Error ? error.message : String(error);
        process.stderr.write(
          `${JSON.stringify({ level: 'warn', event: 'live_export_error', message })}\n`,
        );
      },
    ),
  ]);
  const signalController = new PersistedRunSignalController(
    store,
    new NodeProcessSignalAdapter(),
    epochClock,
    new StderrSignalControllerErrorHandlerAdapter(),
  );
  const pageErrorClassifier = new IfoodProductPageErrorClassifier();
  const pageGateway = new PlaywrightProductPageGateway(
    browserManager,
    {
      evidenceSelector: new IfoodFailureEvidenceSelector(pageErrorClassifier),
      evidenceRecorder: new FileSystemFailureEvidenceRecorderAdapter(
        failureEvidenceDirectory,
      ),
      options: gatewayOptionsFromEnv(),
    },
  );
  const productCrawler = new CrawlProductFromUrl(
    pageGateway,
    new IfoodProductExtractorFactory().create(),
    pageErrorClassifier,
  );
  const blockGuard = new RunBlockGuard(store, epochClock, (error) => {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(
      `${JSON.stringify({ level: 'warn', event: 'block_guard_error', message })}\n`,
    );
  });
  const rateLimiter = new SlidingWindowStartRateLimiter({
    maxStarts: arguments_.maxStarts,
    intervalMs: arguments_.intervalMs,
  });
  const trafficController =
    blockStrategyFromEnv() === 'continue'
      ? new PassthroughRunTrafficController(rateLimiter)
      : new ConservativeRunTrafficController(
          defaultRunTrafficProtectionOptions,
          rateLimiter,
          new SystemSleeper(),
          epochClock,
          () => blockGuard.trigger(),
        );
  const crawlRunner = new ProductCrawlRunner(
    productCrawler,
    new PerformanceMonotonicClock(),
    new SelectiveRetryPolicy(retryPolicyOptionsFromEnv()),
    trafficController,
    new ExponentialRetryDelayPolicy(
      defaultRetryDelayOptions,
      new MathRandomSource(),
      epochClock,
    ),
    new SystemSleeper(),
  );
  const identifierGenerator = new RandomUuidGenerator();
  const jobExecutor = new PersistedCrawlJobExecutor(
    store,
    crawlRunner,
    epochClock,
    identifierGenerator,
    observer,
  );
  const orchestrator = new PersistedCrawlRunOrchestrator(
    store,
    jobExecutor,
    epochClock,
    observer,
  );
  const preparer = new PreparePersistedCrawlRun(
    new XlsxUrlInputReader(),
    store,
    epochClock,
    identifierGenerator,
    new Sha256StringHasher(),
  );
  const workflow = new PersistedCrawlWorkflow(
    preparer,
    store,
    orchestrator,
    new CompositeRunExecutionLifecycle([signalController, blockGuard]),
  );

  return {
    workflow,
    signalController,
    blockGuard,
    browserManager,
    database,
    epochClock,
    observer,
    reportBuilder,
    reportExporter,
  };
}
