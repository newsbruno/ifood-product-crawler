import type { PersistedCrawlWorkflow } from '../../application/persistence/persisted-crawl-workflow.js';
import type { PersistedRunSignalController } from '../../application/persistence/controllers/persisted-run-signal.controller.js';
import type { RunBlockGuard } from '../../application/persistence/controllers/run-block-guard.js';
import type { SqliteDatabaseAdapter } from '../../infrastructure/persistence/sqlite/adapters/sqlite-database.adapter.js';
import type { PlaywrightBrowserManager } from '../../infrastructure/playwright/playwright-browser-manager.js';
import type { EpochClock } from '../../application/interfaces/epoch-clock.interface.js';
import type { CloseablePersistedCrawlObserver } from '../../application/observability/interfaces/closeable-persisted-crawl-observer.interface.js';
import type { BuildCrawlRunReport } from '../../application/reporting/build-crawl-run-report.js';
import type { FileSystemCrawlRunReportExporterAdapter } from '../../infrastructure/reporting/adapters/file-system-crawl-run-report-exporter.adapter.js';

export interface PersistedCrawlRuntime {
  workflow: PersistedCrawlWorkflow;
  signalController: PersistedRunSignalController;
  blockGuard: RunBlockGuard;
  browserManager: PlaywrightBrowserManager;
  database: SqliteDatabaseAdapter;
  epochClock: EpochClock;
  observer: CloseablePersistedCrawlObserver;
  reportBuilder: BuildCrawlRunReport;
  reportExporter: FileSystemCrawlRunReportExporterAdapter;
}
