export type ScheduledTask<Result> = () => Promise<Result>;

export interface TaskScheduler {
  run<Result>(tasks: ScheduledTask<Result>[]): Promise<Result[]>;
}
