export interface TimeProvider {
  now(): number;
  sleep(durationMs: number): Promise<void>;
}
