import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { createPersistedCrawlRuntime } from '../persisted-crawl-runtime.factory.js';

describe('createPersistedCrawlRuntime', () => {
  it('migrates the database without launching a browser', async () => {
    const temporaryDirectory = mkdtempSync(join(tmpdir(), 'crawler-runtime-'));
    const databasePath = join(temporaryDirectory, 'crawler.sqlite');
    const runtime = createPersistedCrawlRuntime(
      {
        mode: 'create',
        filePath: 'products.xlsx',
        databasePath,
        browserName: 'firefox',
        concurrency: 2,
        maxStarts: 1,
        intervalMs: 1000,
      },
      'database/sqlite/migrations',
      join(temporaryDirectory, 'execution.log'),
    );

    try {
      expect(
        runtime.database.get(
          'SELECT COUNT(*) AS count FROM schema_migrations',
        ),
      ).toEqual({ count: 7 });
      expect(runtime.browserManager.getOpenContextCount()).toBe(0);
    } finally {
      runtime.signalController.stop();
      await runtime.browserManager.close();
      await runtime.observer.close();
      runtime.database.close();
      rmSync(temporaryDirectory, { recursive: true, force: true });
    }
  });
});
