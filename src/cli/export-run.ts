import { BuildCrawlRunReport } from '../application/reporting/build-crawl-run-report.js';
import { SqliteCrawlerStoreAdapter } from '../infrastructure/persistence/sqlite/adapters/sqlite-crawler-store.adapter.js';
import { FileSystemCrawlRunReportExporterAdapter } from '../infrastructure/reporting/adapters/file-system-crawl-run-report-exporter.adapter.js';
import { createSqliteMigrationRunner } from './database/factories/sqlite-migration-runner.factory.js';
import { exportRunArgumentsSchema } from './schemas/export-run-arguments.schema.js';

const argumentsResult = exportRunArgumentsSchema.safeParse({
  runId: process.argv[2],
  databasePath: process.argv[3] ?? 'data/crawler.sqlite',
  outputDirectory: process.argv[4] ?? 'data/output',
});

if (!argumentsResult.success) {
  throw new Error(
    'Usage: npm run export:run -- <run-id> [database-path] [output-directory]',
  );
}

const { database, runner } = createSqliteMigrationRunner(
  argumentsResult.data.databasePath,
  'database/sqlite/migrations',
);

try {
  runner.migrate();
  const store = new SqliteCrawlerStoreAdapter(database);
  const report = new BuildCrawlRunReport(store).execute({
    runId: argumentsResult.data.runId,
  });
  const artifacts = await new FileSystemCrawlRunReportExporterAdapter().export({
    report,
    outputDirectory: argumentsResult.data.outputDirectory,
  });
  process.stdout.write(
    `${JSON.stringify({ summary: report.summary, artifacts }, null, 2)}\n`,
  );
} finally {
  database.close();
}
