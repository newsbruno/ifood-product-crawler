import { z } from 'zod';

import { inputUrlRecordSchema } from '../../domain/input-url-record.schema.js';

export const urlInputReportSchema = z
  .object({
    sourceFile: z.string().trim().min(1),
    sheetName: z.string().trim().min(1),
    columnName: z.string().trim().min(1),
    totalDataRows: z.number().int().nonnegative(),
    emptyRows: z.number().int().nonnegative(),
    validRows: z.number().int().nonnegative(),
    invalidRows: z.number().int().nonnegative(),
    duplicateRows: z.number().int().nonnegative(),
    uniqueUrls: z.number().int().nonnegative(),
    records: z.array(inputUrlRecordSchema),
  })
  .superRefine((report, context) => {
    if (report.totalDataRows !== report.emptyRows + report.records.length) {
      context.addIssue({
        code: 'custom',
        message: 'Input row totals are inconsistent.',
        path: ['totalDataRows'],
      });
    }

    if (report.records.length !== report.validRows + report.invalidRows) {
      context.addIssue({
        code: 'custom',
        message: 'Input record totals are inconsistent.',
        path: ['records'],
      });
    }

    if (report.uniqueUrls !== report.validRows - report.duplicateRows) {
      context.addIssue({
        code: 'custom',
        message: 'Unique URL totals are inconsistent.',
        path: ['uniqueUrls'],
      });
    }
  });

export type UrlInputReport = z.infer<typeof urlInputReportSchema>;
