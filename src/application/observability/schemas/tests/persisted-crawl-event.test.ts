import { describe, expect, it } from 'vitest';

import { persistedCrawlEventSchema } from '../persisted-crawl-event.schema.js';

describe('persistedCrawlEventSchema', () => {
  it('validates progress metrics', () => {
    expect(
      persistedCrawlEventSchema.parse({
        event: 'run_progress',
        run_id: '11111111-1111-4111-8111-111111111111',
        occurred_at: '2026-07-13T12:00:00.000Z',
        total_input: 10,
        processed: 4,
        successes: 3,
        failures: 1,
        remaining: 6,
        success_rate: 75,
      }),
    ).toMatchObject({ event: 'run_progress', remaining: 6 });
  });
});
