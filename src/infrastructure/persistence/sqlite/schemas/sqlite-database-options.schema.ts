import { z } from 'zod';

export const sqliteDatabaseOptionsSchema = z.object({
  databasePath: z.string().trim().min(1),
  busyTimeoutMs: z.number().int().positive().max(300_000),
});

export type SqliteDatabaseOptions = z.infer<
  typeof sqliteDatabaseOptionsSchema
>;

export const defaultSqliteDatabaseOptions = {
  databasePath: 'data/crawler.sqlite',
  busyTimeoutMs: 5_000,
} satisfies SqliteDatabaseOptions;
