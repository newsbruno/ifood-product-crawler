import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

import type { SqliteDatabase } from '../interfaces/sqlite-database.interface.js';
import {
  sqliteDatabaseOptionsSchema,
  type SqliteDatabaseOptions,
} from '../schemas/sqlite-database-options.schema.js';

export class SqliteDatabaseAdapter implements SqliteDatabase {
  private readonly database: DatabaseSync;

  constructor(options: SqliteDatabaseOptions) {
    const validatedOptions = sqliteDatabaseOptionsSchema.parse(options);
    const databasePath = this.resolveDatabasePath(validatedOptions.databasePath);

    this.database = new DatabaseSync(databasePath, {
      enableForeignKeyConstraints: true,
      enableDoubleQuotedStringLiterals: false,
      allowExtension: false,
    });
    this.database.exec(`PRAGMA busy_timeout = ${validatedOptions.busyTimeoutMs};`);
    this.database.exec('PRAGMA journal_mode = WAL;');
    this.database.exec('PRAGMA synchronous = NORMAL;');
  }

  exec(sql: string): void {
    this.database.exec(sql);
  }

  run(sql: string, parameters: readonly SQLInputValue[] = []): void {
    this.database.prepare(sql).run(...parameters);
  }

  get(sql: string, parameters: readonly SQLInputValue[] = []): unknown {
    return this.database.prepare(sql).get(...parameters);
  }

  all(sql: string, parameters: readonly SQLInputValue[] = []): unknown[] {
    return this.database.prepare(sql).all(...parameters);
  }

  transaction<Result>(operation: () => Result): Result {
    this.database.exec('BEGIN IMMEDIATE;');

    try {
      const result = operation();
      this.database.exec('COMMIT;');
      return result;
    } catch (error) {
      this.database.exec('ROLLBACK;');
      throw error;
    }
  }

  close(): void {
    this.database.close();
  }

  private resolveDatabasePath(databasePath: string): string {
    if (databasePath === ':memory:') {
      return databasePath;
    }

    const absolutePath = resolve(databasePath);
    mkdirSync(dirname(absolutePath), { recursive: true });
    return absolutePath;
  }
}
