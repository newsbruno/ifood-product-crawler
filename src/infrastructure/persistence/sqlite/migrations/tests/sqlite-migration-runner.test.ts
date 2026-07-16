import { describe, expect, it } from 'vitest';

import type { EpochClock } from '../../../../../application/interfaces/epoch-clock.interface.js';
import { SqliteDatabaseAdapter } from '../../adapters/sqlite-database.adapter.js';
import type { MigrationSource } from '../interfaces/migration-source.interface.js';
import { FileSystemMigrationSource } from '../file-system-migration-source.js';
import type { MigrationDefinition } from '../schemas/migration-definition.schema.js';
import { SqliteMigrationRunner } from '../sqlite-migration-runner.js';

class FixedEpochClock implements EpochClock {
  now(): number {
    return Date.parse('2026-07-13T12:00:00.000Z');
  }
}

class StaticMigrationSource implements MigrationSource {
  constructor(private readonly migrations: MigrationDefinition[]) {}

  load(): MigrationDefinition[] {
    return this.migrations;
  }
}

function createDatabase(): SqliteDatabaseAdapter {
  return new SqliteDatabaseAdapter({
    databasePath: ':memory:',
    busyTimeoutMs: 5_000,
  });
}

describe('SqliteMigrationRunner', () => {
  it('applies all migrations and remains idempotent', () => {
    const database = createDatabase();
    const runner = new SqliteMigrationRunner(
      ':memory:',
      database,
      new FileSystemMigrationSource('database/sqlite/migrations'),
      new FixedEpochClock(),
    );

    try {
      expect(runner.status()).toMatchObject({ appliedCount: 0, pendingCount: 7 });
      expect(runner.migrate()).toMatchObject({ appliedCount: 7, pendingCount: 0 });
      expect(runner.migrate()).toMatchObject({ appliedCount: 7, pendingCount: 0 });
      expect(database.all(
        `SELECT name FROM sqlite_master
         WHERE type = 'table'
         ORDER BY name`,
      )).toEqual(
        expect.arrayContaining([
          { name: 'attempts' },
          { name: 'jobs' },
          { name: 'input_rows' },
          { name: 'products' },
          { name: 'runs' },
          { name: 'schema_migrations' },
        ]),
      );
      expect(database.all(
        `SELECT name FROM sqlite_master
         WHERE type = 'index' AND name NOT LIKE 'sqlite_%'
         ORDER BY name`,
      )).toEqual(
        expect.arrayContaining([
          { name: 'attempts_error_code_idx' },
          { name: 'attempts_job_id_idx' },
          { name: 'jobs_run_status_idx' },
          { name: 'jobs_updated_at_idx' },
          { name: 'jobs_url_hash_idx' },
          { name: 'input_rows_job_id_idx' },
        ]),
      );
      expect(() => database.run(
        `INSERT INTO jobs
          (id, run_id, row_number, raw_url, normalized_url, url_hash,
           status, attempts, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          'job-1',
          'missing-run',
          2,
          'https://example.com',
          'https://example.com/',
          'hash',
          'pending',
          0,
          '2026-07-13T12:00:00.000Z',
          '2026-07-13T12:00:00.000Z',
        ],
      )).toThrow();
    } finally {
      database.close();
    }
  });

  it('rejects an applied migration whose checksum changed', () => {
    const database = createDatabase();
    const migrations = new FileSystemMigrationSource(
      'database/sqlite/migrations',
    ).load();
    const runner = new SqliteMigrationRunner(
      ':memory:',
      database,
      new StaticMigrationSource(migrations),
      new FixedEpochClock(),
    );

    try {
      runner.migrate();
      const changedMigrations = migrations.map((migration) =>
        migration.version === 1
          ? { ...migration, checksum: '0'.repeat(64) }
          : migration,
      );
      const changedRunner = new SqliteMigrationRunner(
        ':memory:',
        database,
        new StaticMigrationSource(changedMigrations),
        new FixedEpochClock(),
      );

      expect(() => changedRunner.status()).toThrow(
        'Applied migration 1 was modified',
      );
    } finally {
      database.close();
    }
  });
});
