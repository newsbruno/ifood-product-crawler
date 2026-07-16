import { describe, expect, it } from 'vitest';

import { batchCrawlEventSchema } from '../batch-crawl-event.schema.js';

describe('batchCrawlEventSchema', () => {
  it('validates batch progress counters', () => {
    expect(
      batchCrawlEventSchema.parse({
        event: 'batch_progress',
        navigationTasks: 20,
        processedTasks: 7,
        activeTasks: 2,
        successes: 5,
        unavailable: 1,
        blocked: 1,
        failures: 2,
        remaining: 13,
      }),
    ).toMatchObject({ event: 'batch_progress', remaining: 13, blocked: 1 });
  });
});
