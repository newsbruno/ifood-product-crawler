import { describe, expect, it } from 'vitest';

import { LocalTaskScheduler } from '../local-task-scheduler.js';

describe('LocalTaskScheduler', () => {
  it('preserves task result order while limiting concurrency', async () => {
    const scheduler = new LocalTaskScheduler({ concurrency: 2 });
    let activeTasks = 0;
    let maximumActiveTasks = 0;
    const tasks = [40, 5, 20, 1].map((durationMs, index) => async () => {
      activeTasks += 1;
      maximumActiveTasks = Math.max(maximumActiveTasks, activeTasks);
      await new Promise<void>((resolve) => setTimeout(resolve, durationMs));
      activeTasks -= 1;
      return index;
    });

    const results = await scheduler.run(tasks);

    expect(results).toEqual([0, 1, 2, 3]);
    expect(maximumActiveTasks).toBe(2);
  });

  it('runs sequentially when concurrency is one', async () => {
    const scheduler = new LocalTaskScheduler({ concurrency: 1 });
    const events: string[] = [];

    await scheduler.run([
      async () => {
        events.push('first-start');
        await Promise.resolve();
        events.push('first-end');
      },
      async () => {
        events.push('second-start');
        events.push('second-end');
      },
    ]);

    expect(events).toEqual(['first-start', 'first-end', 'second-start', 'second-end']);
  });
});
