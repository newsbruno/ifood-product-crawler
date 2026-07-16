import { SqliteDatabaseAdapter } from '../../../infrastructure/persistence/sqlite/adapters/sqlite-database.adapter.js';
import { FileSystemMigrationSource } from '../../../infrastructure/persistence/sqlite/migrations/file-system-migration-source.js';
import { SqliteMigrationRunner } from '../../../infrastructure/persistence/sqlite/migrations/sqlite-migration-runner.js';
import { defaultSqliteDatabaseOptions } from '../../../infrastructure/persistence/sqlite/schemas/sqlite-database-options.schema.js';
import { SystemEpochClock } from '../../../infrastructure/timing/system-epoch-clock.js';

export function createSqliteMigrationRunner(
  databasePath: string,
  migrationsPath: string,
): {
  database: SqliteDatabaseAdapter;
  runner: SqliteMigrationRunner;
} {
  const database = new SqliteDatabaseAdapter({
    ...defaultSqliteDatabaseOptions,
    databasePath,
  });
  const runner = new SqliteMigrationRunner(
    databasePath,
    database,
    new FileSystemMigrationSource(migrationsPath),
    new SystemEpochClock(),
  );

  return { database, runner };
}
