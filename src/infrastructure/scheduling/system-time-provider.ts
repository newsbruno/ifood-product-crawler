import type { TimeProvider } from './interfaces/time-provider.interface.js';

export class SystemTimeProvider implements TimeProvider {
  now(): number {
    return Date.now();
  }

  async sleep(durationMs: number): Promise<void> {
    await new Promise<void>((resolve) => setTimeout(resolve, durationMs));
  }
}
