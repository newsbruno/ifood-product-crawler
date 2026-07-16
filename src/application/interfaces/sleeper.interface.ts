export interface Sleeper {
  sleep(durationMs: number): Promise<void>;
}
