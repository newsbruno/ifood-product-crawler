import { PersistedCrawlController } from './controllers/persisted-crawl.controller.js';
import { BLOCKED_RUN_EXIT_CODE } from './constants/exit-codes.js';
import { persistedCrawlArgumentsSchema } from './schemas/persisted-crawl-arguments.schema.js';

const mode = process.argv[2];
const argumentsResult = persistedCrawlArgumentsSchema.safeParse({
  mode,
  filePath: mode === 'create' ? process.argv[3] : undefined,
  runId: mode === 'resume' ? process.argv[3] : undefined,
  databasePath: process.argv[4] ?? 'data/crawler.sqlite',
  browserName: process.argv[5] ?? 'firefox',
  concurrency: process.argv[6] ?? '2',
  maxStarts: process.argv[7] ?? '1',
  intervalMs: process.argv[8] ?? '1000',
  staleAfterMs: process.argv[9] ?? '300000',
});

if (!argumentsResult.success) {
  throw new Error(
    'Uso: npm run crawl:persisted -- <create|resume> <arquivo-xlsx|run-id> [banco] [firefox|chromium] [concorrência] [inícios] [intervalo-ms] [idade-ms]',
  );
}

const outcome = await new PersistedCrawlController().execute(
  argumentsResult.data,
);

if (outcome.status === 'blocked') {
  process.exitCode = BLOCKED_RUN_EXIT_CODE;
}
