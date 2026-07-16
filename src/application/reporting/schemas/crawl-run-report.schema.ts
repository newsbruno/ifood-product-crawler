import { z } from 'zod';

import { crawlRunExportRowSchema } from './crawl-run-export-row.schema.js';
import { crawlRunSummarySchema } from './crawl-run-summary.schema.js';

export const crawlRunReportSchema = z
  .object({
    summary: crawlRunSummarySchema,
    rows: z.array(crawlRunExportRowSchema),
  })
  .superRefine((report, context) => {
    if (report.rows.length !== report.summary.total_input) {
      context.addIssue({
        code: 'custom',
        message: 'Export row count must match the original input count.',
        path: ['rows'],
      });
    }
    // Em um retrato parcial (execução ainda não concluída) as linhas pendentes
    // aparecem como erro provisório, então os totais ainda estão em movimento.
    if (report.summary.status !== 'completed') {
      return;
    }
    const successes = report.rows.filter((row) => row.status === 'success').length;
    const failures = report.rows.length - successes;
    if (successes !== report.summary.successes) {
      context.addIssue({
        code: 'custom',
        message: 'Export success rows must match summary successes.',
        path: ['summary', 'successes'],
      });
    }
    if (failures !== report.summary.failures) {
      context.addIssue({
        code: 'custom',
        message: 'Export error rows must match summary failures.',
        path: ['summary', 'failures'],
      });
    }
  });

export type CrawlRunReport = z.infer<typeof crawlRunReportSchema>;
