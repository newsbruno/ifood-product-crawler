import { describe, expect, it } from 'vitest';

import type { CrawlRunRecord } from '../../../../domain/persistence/crawl-run-record.schema.js';
import type { EpochClock } from '../../../interfaces/epoch-clock.interface.js';
import type { CrawlRunInterrupter } from '../../interfaces/crawl-run-interrupter.interface.js';
import type { InterruptCrawlRunInput } from '../../schemas/interrupt-crawl-run-input.schema.js';
import { RunBlockGuard } from '../run-block-guard.js';

const runId = '22222222-2222-4222-8222-222222222222';

class FixedClock implements EpochClock {
  constructor(private readonly value: number) {}

  now(): number {
    return this.value;
  }
}

class RecordingInterrupter implements CrawlRunInterrupter {
  readonly calls: InterruptCrawlRunInput[] = [];

  constructor(private readonly onCall: (() => void) | null = null) {}

  interruptRun(input: InterruptCrawlRunInput): CrawlRunRecord {
    this.calls.push(input);
    this.onCall?.();
    return {
      id: input.runId,
      startedAt: new Date(0).toISOString(),
      finishedAt: input.interruptedAt,
      inputFile: 'input.xlsx',
      totalUrls: 1,
      successes: 0,
      failures: 0,
      status: 'interrupted',
    };
  }
}

describe('RunBlockGuard', () => {
  it('interrupts the active run only once', () => {
    const interrupter = new RecordingInterrupter();
    const guard = new RunBlockGuard(interrupter, new FixedClock(5000));

    guard.start({ runId });
    guard.trigger();
    guard.trigger();

    expect(guard.wasTriggered()).toBe(true);
    expect(interrupter.calls).toEqual([
      { runId, interruptedAt: new Date(5000).toISOString() },
    ]);
  });

  it('does nothing when no run is active', () => {
    const interrupter = new RecordingInterrupter();
    const guard = new RunBlockGuard(interrupter, new FixedClock(1000));

    guard.trigger();

    expect(guard.wasTriggered()).toBe(false);
    expect(interrupter.calls).toEqual([]);
  });

  it('records the trigger and reports errors when interruption fails', () => {
    const errors: unknown[] = [];
    const interrupter = new RecordingInterrupter(() => {
      throw new Error('run already finished');
    });
    const guard = new RunBlockGuard(interrupter, new FixedClock(2000), (error) =>
      errors.push(error),
    );

    guard.start({ runId });
    guard.trigger();

    expect(guard.wasTriggered()).toBe(true);
    expect(errors).toHaveLength(1);
  });

  it('resets the trigger flag when a new run starts', () => {
    const interrupter = new RecordingInterrupter();
    const guard = new RunBlockGuard(interrupter, new FixedClock(3000));

    guard.start({ runId });
    guard.trigger();
    guard.stop();
    guard.start({ runId });

    expect(guard.wasTriggered()).toBe(false);
  });
});
