import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { PinoPersistedCrawlObserverAdapter } from '../pino-persisted-crawl-observer.adapter.js';

describe('PinoPersistedCrawlObserverAdapter', () => {
  it('writes validated JSON Lines without process metadata', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'crawl-log-'));
    const logPath = join(directory, 'execution.log');
    const observer = new PinoPersistedCrawlObserverAdapter(logPath);

    try {
      observer.observe({
        event: 'run_started',
        run_id: '11111111-1111-4111-8111-111111111111',
        occurred_at: '2026-07-13T12:00:00.000Z',
        total_input: 3,
        total_unique: 2,
        concurrency: 1,
      });
      await observer.close();

      const entry = JSON.parse(readFileSync(logPath, 'utf8')) as Record<
        string,
        unknown
      >;
      expect(entry).toMatchObject({
        level: 30,
        event: 'run_started',
        total_input: 3,
      });
      expect(entry).not.toHaveProperty('pid');
      expect(entry).not.toHaveProperty('hostname');
    } finally {
      await observer.close();
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
