import { XlsxInputFileLocator } from '../infrastructure/input/xlsx-input-file-locator.js';
import { PersistedCrawlController } from './controllers/persisted-crawl.controller.js';
import { BLOCKED_RUN_EXIT_CODE } from './constants/exit-codes.js';
import { persistedCrawlArgumentsSchema } from './schemas/persisted-crawl-arguments.schema.js';

const filePath = await new XlsxInputFileLocator().locate();
const argumentsResult = persistedCrawlArgumentsSchema.parse({
  mode: 'create',
  filePath,
  databasePath: process.env.CRAWLER_DATABASE_PATH ?? 'data/crawler.sqlite',
  browserName: process.env.CRAWLER_BROWSER ?? 'firefox',
  concurrency: process.env.CRAWLER_CONCURRENCY ?? '2',
  maxStarts: process.env.CRAWLER_MAX_STARTS ?? '1',
  intervalMs: process.env.CRAWLER_INTERVAL_MS ?? '1000',
});

process.stderr.write(`Planilha selecionada: ${filePath}\n`);
const outcome = await new PersistedCrawlController().execute(argumentsResult);

if (outcome.status === 'blocked') {
  process.exitCode = BLOCKED_RUN_EXIT_CODE;
}
