import { describe, expect, it } from 'vitest';

import { FileSystemMigrationSource } from '../file-system-migration-source.js';

describe('FileSystemMigrationSource', () => {
  it('loads the separated migrations in strict version order', () => {
    const migrations = new FileSystemMigrationSource(
      'database/sqlite/migrations',
    ).load();

    expect(migrations.map((migration) => migration.version)).toEqual([
      1, 2, 3, 4, 5, 6, 7,
    ]);
    expect(migrations.map((migration) => migration.name)).toEqual([
      'create-runs',
      'create-jobs',
      'create-products',
      'create-attempts',
      'create-indexes',
      'create-input-rows',
      'allow-unavailable-product-status',
    ]);
    expect(migrations.every((migration) => migration.downSql !== null)).toBe(
      true,
    );
  });
});
