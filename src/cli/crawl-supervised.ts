import { XlsxInputFileLocator } from '../infrastructure/input/xlsx-input-file-locator.js';
import { CrawlSupervisor } from '../application/supervision/crawl-supervisor.js';
import { SystemEpochClock } from '../infrastructure/timing/system-epoch-clock.js';
import { SystemSleeper } from '../infrastructure/timing/system-sleeper.js';
import { PersistedSupervisedCrawlRunner } from './supervision/persisted-supervised-crawl-runner.js';
import { PlaywrightBlockClearanceProbe } from './supervision/playwright-block-clearance-probe.js';
import { StderrSupervisorReporter } from './supervision/stderr-supervisor-reporter.js';
import { supervisedCrawlArgumentsSchema } from './schemas/supervised-crawl-arguments.schema.js';
import { SUPERVISOR_EXHAUSTED_EXIT_CODE } from './constants/exit-codes.js';

const filePath =
  process.argv[2]?.trim() || (await new XlsxInputFileLocator().locate());
const cooldownHours = Number.parseFloat(process.env.BLOCK_COOLDOWN_HOURS ?? '2');
const cooldownMs = Number.isFinite(cooldownHours)
  ? Math.round(cooldownHours * 3_600_000)
  : Number.NaN;
const budgetHoursValue = process.env.RUN_BUDGET_HOURS?.trim();
const budgetHours =
  budgetHoursValue === undefined || budgetHoursValue === ''
    ? null
    : Number.parseFloat(budgetHoursValue);
const budgetMs =
  budgetHours === null
    ? null
    : Number.isFinite(budgetHours)
      ? Math.round(budgetHours * 3_600_000)
      : Number.NaN;

const argumentsResult = supervisedCrawlArgumentsSchema.safeParse({
  filePath,
  databasePath: process.env.CRAWLER_DATABASE_PATH ?? 'data/crawler.sqlite',
  browserName: process.env.CRAWLER_BROWSER ?? 'firefox',
  concurrency: process.env.CRAWLER_CONCURRENCY ?? '1',
  maxStarts: process.env.CRAWLER_MAX_STARTS ?? '1',
  intervalMs: process.env.CRAWLER_INTERVAL_MS ?? '4000',
  staleAfterMs: process.env.CRAWLER_STALE_AFTER_MS ?? '300000',
  cooldownMs,
  maxCycles: process.env.BLOCK_MAX_CYCLES ?? '12',
  budgetMs,
  probeUrl: process.env.BLOCK_PROBE_URL?.trim() || null,
});

if (!argumentsResult.success) {
  throw new Error(
    'Configuração do supervisor inválida. Verifique as variáveis BLOCK_* e CRAWLER_*.',
  );
}

const configuration = argumentsResult.data;
const runner = new PersistedSupervisedCrawlRunner({
  filePath: configuration.filePath,
  databasePath: configuration.databasePath,
  browserName: configuration.browserName,
  concurrency: configuration.concurrency,
  maxStarts: configuration.maxStarts,
  intervalMs: configuration.intervalMs,
  staleAfterMs: configuration.staleAfterMs,
});
const probe =
  configuration.probeUrl === null
    ? null
    : new PlaywrightBlockClearanceProbe(
        configuration.probeUrl,
        configuration.browserName,
      );
const supervisor = new CrawlSupervisor(
  runner,
  new SystemSleeper(),
  {
    cooldownMs: configuration.cooldownMs,
    maxCycles: configuration.maxCycles,
    budgetMs: configuration.budgetMs,
  },
  probe,
  new StderrSupervisorReporter(),
  new SystemEpochClock(),
);

const result = await supervisor.run();
process.stderr.write(
  `${JSON.stringify({ event: 'supervisor_finished', ...result })}\n`,
);

if (result.status === 'exhausted') {
  process.exitCode = SUPERVISOR_EXHAUSTED_EXIT_CODE;
}
