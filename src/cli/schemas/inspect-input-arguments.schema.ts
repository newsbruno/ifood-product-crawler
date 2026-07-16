import { z } from 'zod';

export const inspectInputArgumentsSchema = z.object({
  filePath: z.string().trim().min(1),
  sheetName: z.string().trim().min(1).optional(),
  columnName: z.string().trim().min(1),
});
