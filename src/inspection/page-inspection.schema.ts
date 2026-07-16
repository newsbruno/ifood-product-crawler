import { z } from 'zod';

import { browserNameSchema } from '../infrastructure/playwright/browser-name.schema.js';

const responseRecordSchema = z.object({
  status: z.number().int(),
  contentType: z.string().nullable(),
  retryAfter: z.string().nullable(),
  resourceType: z.string(),
  url: z.url(),
});

const requestFailureSchema = z.object({
  errorText: z.string().nullable(),
  resourceType: z.string(),
  url: z.url(),
});

export const pageInspectionSchema = z.object({
  inspectedAt: z.iso.datetime(),
  browserName: browserNameSchema,
  requestedUrl: z.url(),
  finalUrl: z.url(),
  httpStatus: z.number().int().nullable(),
  contentType: z.string().nullable(),
  pageTitle: z.string(),
  bodyTextSample: z.string(),
  headings: z.array(z.string()),
  metadata: z.record(z.string(), z.string()),
  jsonLdBlocks: z.array(
    z.object({
      validJson: z.boolean(),
      types: z.array(z.string()),
      sample: z.string(),
    }),
  ),
  embeddedJsonScripts: z.array(
    z.object({
      id: z.string().nullable(),
      type: z.string(),
      size: z.number().int().nonnegative(),
      sample: z.string(),
    }),
  ),
  imageCandidates: z.array(z.url()),
  frames: z.array(z.object({ url: z.string(), textSample: z.string() })),
  requestFailures: z.array(requestFailureSchema),
  relevantResponses: z.array(responseRecordSchema),
});

export type PageInspection = z.infer<typeof pageInspectionSchema>;
