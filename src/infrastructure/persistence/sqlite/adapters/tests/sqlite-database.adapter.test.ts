import { describe, expect, it } from 'vitest';

import { SqliteDatabaseAdapter } from '../sqlite-database.adapter.js';

describe('SqliteDatabaseAdapter', () => {
  it('enables foreign keys and configures the busy timeout', () => {
    const database = new SqliteDatabaseAdapter({
      databasePath: ':memory:',
      busyTimeoutMs: 7_000,
    });

    try {
      expect(database.get('PRAGMA foreign_keys;')).toEqual({ foreign_keys: 1 });
      expect(database.get('PRAGMA busy_timeout;')).toEqual({ timeout: 7_000 });
    } finally {
      database.close();
    }
  });

  it('rolls back a failed transaction', () => {
    const database = new SqliteDatabaseAdapter({
      databasePath: ':memory:',
      busyTimeoutMs: 5_000,
    });

    try {
      database.exec('CREATE TABLE values_table (value TEXT NOT NULL);');

      expect(() => database.transaction(() => {
        database.run('INSERT INTO values_table (value) VALUES (?)', ['saved']);
        throw new Error('Failure');
      })).toThrow('Failure');

      expect(database.all('SELECT value FROM values_table;')).toEqual([]);
    } finally {
      database.close();
    }
  });
});
