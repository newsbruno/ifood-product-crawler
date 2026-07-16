import type { PersistedCrawlArguments } from '../schemas/persisted-crawl-arguments.schema.js';
import { createPersistedCrawlRuntime } from '../factories/persisted-crawl-runtime.factory.js';
import { PersistedCrawlOutputMapper } from '../mappers/persisted-crawl-output.mapper.js';
import type { PersistedCrawlRunOutcome } from '../interfaces/persisted-crawl-run-outcome.interface.js';

export class PersistedCrawlController {
  async execute(
    arguments_: PersistedCrawlArguments,
  ): Promise<PersistedCrawlRunOutcome> {
    const outputDirectory =
      process.env.CRAWLER_OUTPUT_DIRECTORY?.trim() || 'data/output';
    const runtime = createPersistedCrawlRuntime(
      arguments_,
      'database/sqlite/migrations',
      process.env.CRAWLER_LOG_PATH?.trim() || 'evidence/execution.log',
      process.env.CRAWLER_EVIDENCE_DIRECTORY?.trim() || 'evidence/errors',
      outputDirectory,
    );

    try {
      const workflowInput =
        arguments_.mode === 'create'
          ? {
              mode: 'create' as const,
              filePath: arguments_.filePath,
              concurrency: arguments_.concurrency,
            }
          : (() => {
              const resumedAtMs = runtime.epochClock.now();
              return {
                mode: 'resume' as const,
                runId: arguments_.runId,
                staleBefore: new Date(
                  resumedAtMs - arguments_.staleAfterMs,
                ).toISOString(),
                resumedAt: new Date(resumedAtMs).toISOString(),
                concurrency: arguments_.concurrency,
              };
            })();
      const result = await runtime.workflow.execute(workflowInput);
      const artifacts =
        result.execution.run.status === 'completed'
          ? await runtime.reportExporter.export({
              report: runtime.reportBuilder.execute({
                runId: result.execution.run.id,
              }),
              outputDirectory,
            })
          : null;

      if (artifacts !== null) {
        runtime.observer.observe({
          event: 'run_exported',
          run_id: result.execution.run.id,
          occurred_at: new Date(runtime.epochClock.now()).toISOString(),
          products_json_path: artifacts.productsJsonPath,
          products_csv_path: artifacts.productsCsvPath,
          summary_json_path: artifacts.summaryJsonPath,
          summary_text_path: artifacts.summaryTextPath,
        });
      }

      const output = new PersistedCrawlOutputMapper().map(
        result,
        arguments_.databasePath,
        artifacts,
      );
      process.stdout.write(`${JSON.stringify(output, null, 2)}\n`);

      const run = result.execution.run;
      const status =
        run.status === 'completed'
          ? 'completed'
          : runtime.blockGuard.wasTriggered()
            ? 'blocked'
            : 'stopped';

      return { status, runId: run.id };
    } finally {
      runtime.signalController.stop();
      await runtime.browserManager.close();
      await runtime.observer.close();
      runtime.database.close();
    }
  }
}
