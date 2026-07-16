import { z } from 'zod';

export const exportRunArgumentsSchema = z.object({
  runId: z.uuid(),
  databasePath: z.string().trim().min(1),
  outputDirectory: z.string().trim().min(1),
});

export type ExportRunArguments = z.infer<typeof exportRunArgumentsSchema>;
