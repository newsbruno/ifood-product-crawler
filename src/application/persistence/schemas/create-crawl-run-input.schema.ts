import { z } from 'zod';

import { crawlErrorCodes } from '../../../domain/classified-error.schema.js';
import { persistedJobStatusSchema } from '../../../domain/persistence/job-status.schema.js';

const createCrawlJobInputSchema = z.object({
  id: z.uuid(),
  rowNumber: z.number().int().positive(),
  rawUrl: z.string().trim().min(1),
  normalizedUrl: z.url().nullable(),
  urlHash: z.string().regex(/^[a-f0-9]{64}$/),
  status: persistedJobStatusSchema,
  lastErrorCode: z.enum(crawlErrorCodes).nullable(),
  lastErrorMessage: z.string().trim().min(1).nullable(),
});

const createInputRowInputSchema = z.object({
  rowNumber: z.number().int().positive(),
  rawUrl: z.string().trim().min(1),
  normalizedUrl: z.url().nullable(),
  jobId: z.uuid(),
  duplicateOfRowNumber: z.number().int().positive().nullable(),
});

export const createCrawlRunInputSchema = z
  .object({
    id: z.uuid(),
    inputFile: z.string().trim().min(1),
    startedAt: z.string().datetime(),
    totalUrls: z.number().int().nonnegative(),
    jobs: z.array(createCrawlJobInputSchema),
    inputRows: z.array(createInputRowInputSchema),
  })
  .superRefine((input, context) => {
    const jobIds = new Set(input.jobs.map((job) => job.id));
    const jobRows = new Set(input.jobs.map((job) => job.rowNumber));
    const inputRowNumbers = new Set(input.inputRows.map((row) => row.rowNumber));

    if (jobIds.size !== input.jobs.length) {
      context.addIssue({
        code: 'custom',
        message: 'Job identifiers must be unique.',
        path: ['jobs'],
      });
    }

    if (jobRows.size !== input.jobs.length) {
      context.addIssue({
        code: 'custom',
        message: 'Job row numbers must be unique.',
        path: ['jobs'],
      });
    }

    if (inputRowNumbers.size !== input.inputRows.length) {
      context.addIssue({
        code: 'custom',
        message: 'Input row numbers must be unique.',
        path: ['inputRows'],
      });
    }

    if (input.totalUrls !== input.inputRows.length) {
      context.addIssue({
        code: 'custom',
        message: 'Total URLs must equal the persisted input-row count.',
        path: ['totalUrls'],
      });
    }

    input.jobs.forEach((job, index) => {
      const primaryRow = input.inputRows.find(
        (row) => row.rowNumber === job.rowNumber && row.jobId === job.id,
      );
      if (primaryRow === undefined) {
        context.addIssue({
          code: 'custom',
          message: 'Every job requires a matching primary input row.',
          path: ['jobs', index, 'rowNumber'],
        });
      }

      if (job.normalizedUrl === null) {
        if (
          job.status !== 'failed_permanent' ||
          job.lastErrorCode !== 'INVALID_URL' ||
          job.lastErrorMessage === null
        ) {
          context.addIssue({
            code: 'custom',
            message: 'Invalid jobs must start as permanent INVALID_URL failures.',
            path: ['jobs', index],
          });
        }
      } else if (
        job.status !== 'pending' ||
        job.lastErrorCode !== null ||
        job.lastErrorMessage !== null
      ) {
        context.addIssue({
          code: 'custom',
          message: 'Valid jobs must start pending without an error.',
          path: ['jobs', index],
        });
      }
    });

    input.inputRows.forEach((row, index) => {
      if (!jobIds.has(row.jobId)) {
        context.addIssue({
          code: 'custom',
          message: 'Input row references an unknown job.',
          path: ['inputRows', index, 'jobId'],
        });
      }

      if (
        row.duplicateOfRowNumber !== null &&
        !inputRowNumbers.has(row.duplicateOfRowNumber)
      ) {
        context.addIssue({
          code: 'custom',
          message: 'Duplicate input row references an unknown row.',
          path: ['inputRows', index, 'duplicateOfRowNumber'],
        });
      }
    });
  });

export type CreateCrawlRunInput = z.infer<typeof createCrawlRunInputSchema>;
