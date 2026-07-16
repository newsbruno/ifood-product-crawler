import { z } from 'zod';

import type { EpochClock } from '../../../../application/interfaces/epoch-clock.interface.js';
import type { SqliteDatabase } from '../interfaces/sqlite-database.interface.js';
import type { MigrationSource } from './interfaces/migration-source.interface.js';
import {
  migrationStatusSchema,
  type MigrationStatus,
} from './schemas/migration-status.schema.js';

const appliedMigrationRowSchema = z.object({
  version: z.number().int().positive(),
  name: z.string().trim().min(1),
  checksum: z.string().regex(/^[a-f0-9]{64}$/),
  applied_at: z.string().datetime(),
});

export class SqliteMigrationRunner {
  constructor(
    private readonly databasePath: string,
    private readonly database: SqliteDatabase,
    private readonly migrationSource: MigrationSource,
    private readonly epochClock: EpochClock,
  ) {}

  migrate(): MigrationStatus {
    this.initializeMigrationTable();
    const migrations = this.migrationSource.load();
    const appliedMigrations = this.loadAppliedMigrations();

    for (const migration of migrations) {
      const appliedMigration = appliedMigrations.get(migration.version);
      if (appliedMigration !== undefined) {
        this.validateAppliedMigration(migration, appliedMigration);
        continue;
      }

      this.database.transaction(() => {
        this.database.exec(migration.upSql);
        this.database.run(
          `INSERT INTO schema_migrations
            (version, name, checksum, applied_at)
           VALUES (?, ?, ?, ?)`,
          [
            migration.version,
            migration.name,
            migration.checksum,
            new Date(this.epochClock.now()).toISOString(),
          ],
        );
      });
    }

    return this.status();
  }

  status(): MigrationStatus {
    this.initializeMigrationTable();
    const migrations = this.migrationSource.load();
    const appliedMigrations = this.loadAppliedMigrations();
    const items = migrations.map((migration) => {
      const appliedMigration = appliedMigrations.get(migration.version);
      if (appliedMigration !== undefined) {
        this.validateAppliedMigration(migration, appliedMigration);
      }

      return {
        version: migration.version,
        name: migration.name,
        checksum: migration.checksum,
        status: appliedMigration === undefined ? 'pending' : 'applied',
        appliedAt: appliedMigration?.applied_at ?? null,
      };
    });

    return migrationStatusSchema.parse({
      databasePath: this.databasePath,
      appliedCount: items.filter((item) => item.status === 'applied').length,
      pendingCount: items.filter((item) => item.status === 'pending').length,
      migrations: items,
    });
  }

  private initializeMigrationTable(): void {
    this.database.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        checksum TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );
    `);
  }

  private loadAppliedMigrations(): Map<number, z.infer<typeof appliedMigrationRowSchema>> {
    const rows = z.array(appliedMigrationRowSchema).parse(
      this.database.all(
        `SELECT version, name, checksum, applied_at
         FROM schema_migrations
         ORDER BY version`,
      ),
    );

    return new Map(rows.map((row) => [row.version, row]));
  }

  private validateAppliedMigration(
    migration: { version: number; name: string; checksum: string },
    appliedMigration: z.infer<typeof appliedMigrationRowSchema>,
  ): void {
    if (
      migration.name !== appliedMigration.name ||
      migration.checksum !== appliedMigration.checksum
    ) {
      throw new Error(`Applied migration ${migration.version} was modified`);
    }
  }
}
