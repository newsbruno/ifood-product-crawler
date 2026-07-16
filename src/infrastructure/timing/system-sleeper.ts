import type { Sleeper } from '../../application/interfaces/sleeper.interface.js';

export class SystemSleeper implements Sleeper {
  async sleep(durationMs: number): Promise<void> {
    await new Promise<void>((resolve) => setTimeout(resolve, durationMs));
  }
}
