import { z } from 'zod';

export const databaseMigrationArgumentsSchema = z.object({
  databasePath: z.string().trim().min(1),
  migrationsPath: z.string().trim().min(1),
});
