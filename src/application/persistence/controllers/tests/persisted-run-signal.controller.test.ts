import { describe, expect, it } from 'vitest';

import type { CrawlRunRecord } from '../../../../domain/persistence/crawl-run-record.schema.js';
import type { EpochClock } from '../../../interfaces/epoch-clock.interface.js';
import type {
  ProcessSignalListener,
  ProcessSignalSource,
} from '../../../interfaces/process-signal-source.interface.js';
import type { ProcessSignal } from '../../../schemas/process-signal.schema.js';
import type { CrawlRunInterrupter } from '../../interfaces/crawl-run-interrupter.interface.js';
import type { SignalControllerErrorHandler } from '../../interfaces/signal-controller-error-handler.interface.js';
import type { InterruptCrawlRunInput } from '../../schemas/interrupt-crawl-run-input.schema.js';
import { PersistedRunSignalController } from '../persisted-run-signal.controller.js';

class FakeProcessSignalSource implements ProcessSignalSource {
  private readonly listeners = new Set<ProcessSignalListener>();

  subscribe(listener: ProcessSignalListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit(signal: ProcessSignal): void {
    [...this.listeners].forEach((listener) => listener(signal));
  }

  listenerCount(): number {
    return this.listeners.size;
  }
}

class SequenceEpochClock implements EpochClock {
  constructor(private readonly values: number[]) {}

  now(): number {
    const value = this.values.shift();
    if (value === undefined) {
      throw new Error('Clock value was not configured');
    }
    return value;
  }
}

class RecordingInterrupter implements CrawlRunInterrupter {
  readonly inputs: InterruptCrawlRunInput[] = [];
  failuresRemaining = 0;

  interruptRun(input: InterruptCrawlRunInput): CrawlRunRecord {
    this.inputs.push(input);
    if (this.failuresRemaining > 0) {
      this.failuresRemaining -= 1;
      throw new Error('Interruption failed');
    }
    return {
      id: input.runId,
      startedAt: '2026-07-13T12:00:00.000Z',
      finishedAt: input.interruptedAt,
      inputFile: 'products.xlsx',
      totalUrls: 1,
      successes: 0,
      failures: 0,
      status: 'interrupted',
    };
  }
}

class RecordingErrorHandler implements SignalControllerErrorHandler {
  readonly errors: Array<{ error: unknown; signal: ProcessSignal }> = [];

  handle(error: unknown, signal: ProcessSignal): void {
    this.errors.push({ error, signal });
  }
}

const firstRunId = '11111111-1111-4111-8111-111111111111';
const secondRunId = '22222222-2222-4222-8222-222222222222';

describe('PersistedRunSignalController', () => {
  it('persists only the first shutdown signal for an active run', () => {
    const source = new FakeProcessSignalSource();
    const interrupter = new RecordingInterrupter();
    const controller = new PersistedRunSignalController(
      interrupter,
      source,
      new SequenceEpochClock([Date.parse('2026-07-13T12:05:00.000Z')]),
      new RecordingErrorHandler(),
    );
    controller.start({ runId: firstRunId });

    source.emit('SIGINT');
    source.emit('SIGTERM');

    expect(interrupter.inputs).toEqual([
      {
        runId: firstRunId,
        interruptedAt: '2026-07-13T12:05:00.000Z',
      },
    ]);
  });

  it('unsubscribes when stopped and replaces an existing binding', () => {
    const source = new FakeProcessSignalSource();
    const interrupter = new RecordingInterrupter();
    const controller = new PersistedRunSignalController(
      interrupter,
      source,
      new SequenceEpochClock([Date.parse('2026-07-13T12:06:00.000Z')]),
      new RecordingErrorHandler(),
    );

    controller.start({ runId: firstRunId });
    controller.start({ runId: secondRunId });
    expect(source.listenerCount()).toBe(1);
    source.emit('SIGTERM');
    controller.stop();
    source.emit('SIGINT');

    expect(source.listenerCount()).toBe(0);
    expect(interrupter.inputs).toMatchObject([{ runId: secondRunId }]);
  });

  it('reports interruption errors and permits a later signal retry', () => {
    const source = new FakeProcessSignalSource();
    const interrupter = new RecordingInterrupter();
    interrupter.failuresRemaining = 1;
    const errorHandler = new RecordingErrorHandler();
    const controller = new PersistedRunSignalController(
      interrupter,
      source,
      new SequenceEpochClock([
        Date.parse('2026-07-13T12:05:00.000Z'),
        Date.parse('2026-07-13T12:06:00.000Z'),
      ]),
      errorHandler,
    );
    controller.start({ runId: firstRunId });

    source.emit('SIGINT');
    source.emit('SIGTERM');

    expect(interrupter.inputs).toHaveLength(2);
    expect(errorHandler.errors).toMatchObject([
      { signal: 'SIGINT', error: new Error('Interruption failed') },
    ]);
  });

  it('validates the active run identifier', () => {
    const controller = new PersistedRunSignalController(
      new RecordingInterrupter(),
      new FakeProcessSignalSource(),
      new SequenceEpochClock([]),
      new RecordingErrorHandler(),
    );

    expect(() => controller.start({ runId: 'invalid' })).toThrow();
  });
});
