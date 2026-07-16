import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

import type { MigrationSource } from './interfaces/migration-source.interface.js';
import {
  migrationDefinitionSchema,
  type MigrationDefinition,
} from './schemas/migration-definition.schema.js';
import { migrationMetadataSchema } from './schemas/migration-metadata.schema.js';

export class FileSystemMigrationSource implements MigrationSource {
  constructor(private readonly migrationsPath: string) {}

  load(): MigrationDefinition[] {
    const rootPath = resolve(this.migrationsPath);
    const directoryNames = readdirSync(rootPath, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    const migrations = directoryNames.map((directoryName) =>
      this.loadMigration(rootPath, directoryName),
    );

    this.validateSequence(migrations);
    return migrations;
  }

  private loadMigration(
    rootPath: string,
    directoryName: string,
  ): MigrationDefinition {
    const directoryPath = join(rootPath, directoryName);
    const metadata = migrationMetadataSchema.parse(
      JSON.parse(readFileSync(join(directoryPath, 'migration.json'), 'utf8')),
    );
    const expectedPrefix = metadata.version.toString().padStart(4, '0');

    if (!directoryName.startsWith(`${expectedPrefix}-`)) {
      throw new Error(
        `Migration directory ${directoryName} does not match version ${metadata.version}`,
      );
    }

    const upSql = readFileSync(join(directoryPath, 'up.sql'), 'utf8');
    const downPath = join(directoryPath, 'down.sql');
    const downSql = existsSync(downPath) ? readFileSync(downPath, 'utf8') : null;
    const checksum = createHash('sha256').update(upSql).digest('hex');

    return migrationDefinitionSchema.parse({
      ...metadata,
      directoryName,
      checksum,
      upSql,
      downSql,
    });
  }

  private validateSequence(migrations: MigrationDefinition[]): void {
    migrations.forEach((migration, index) => {
      const expectedVersion = index + 1;
      if (migration.version !== expectedVersion) {
        throw new Error(
          `Expected migration version ${expectedVersion}, received ${migration.version}`,
        );
      }
    });
  }
}
