import { createSqliteMigrationRunner } from './factories/sqlite-migration-runner.factory.js';
import { databaseMigrationArgumentsSchema } from './schemas/database-migration-arguments.schema.js';

const argumentsResult = databaseMigrationArgumentsSchema.safeParse({
  databasePath: process.argv[2] ?? 'data/crawler.sqlite',
  migrationsPath: process.argv[3] ?? 'database/sqlite/migrations',
});

if (!argumentsResult.success) {
  throw new Error(
    'Usage: npm run db:migrate -- [database-path] [migrations-path]',
  );
}

const { database, runner } = createSqliteMigrationRunner(
  argumentsResult.data.databasePath,
  argumentsResult.data.migrationsPath,
);

try {
  process.stdout.write(`${JSON.stringify(runner.migrate(), null, 2)}\n`);
} finally {
  database.close();
}
