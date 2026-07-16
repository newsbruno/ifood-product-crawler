import type {
  ScheduledTask,
  TaskScheduler,
} from '../../application/interfaces/task-scheduler.interface.js';
import {
  schedulerOptionsSchema,
  type SchedulerOptions,
} from './scheduler-options.schema.js';

export class LocalTaskScheduler implements TaskScheduler {
  private readonly options: SchedulerOptions;

  constructor(options: SchedulerOptions) {
    this.options = schedulerOptionsSchema.parse(options);
  }

  async run<Result>(tasks: ScheduledTask<Result>[]): Promise<Result[]> {
    if (tasks.length === 0) {
      return [];
    }

    const results: Array<Result | undefined> = new Array(tasks.length);
    const completed: boolean[] = new Array(tasks.length).fill(false);
    let nextTaskIndex = 0;
    const workerCount = Math.min(this.options.concurrency, tasks.length);

    const workers = Array.from({ length: workerCount }, async () => {
      while (true) {
        const taskIndex = nextTaskIndex;
        nextTaskIndex += 1;

        if (taskIndex >= tasks.length) {
          return;
        }

        const task = tasks[taskIndex];
        if (task === undefined) {
          throw new Error('Scheduled task was not found');
        }

        results[taskIndex] = await task();
        completed[taskIndex] = true;
      }
    });

    await Promise.all(workers);

    return results.map((result, index) => {
      if (completed[index] !== true) {
        throw new Error('Scheduled task did not produce a result');
      }

      return result as Result;
    });
  }
}
