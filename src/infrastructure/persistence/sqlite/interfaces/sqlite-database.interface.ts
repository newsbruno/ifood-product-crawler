import type { SQLInputValue } from 'node:sqlite';

export interface SqliteDatabase {
  exec(sql: string): void;
  run(sql: string, parameters?: readonly SQLInputValue[]): void;
  get(sql: string, parameters?: readonly SQLInputValue[]): unknown;
  all(sql: string, parameters?: readonly SQLInputValue[]): unknown[];
  transaction<Result>(operation: () => Result): Result;
  close(): void;
}
