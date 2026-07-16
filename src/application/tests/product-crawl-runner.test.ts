import { describe, expect, it } from 'vitest';

import type { MonotonicClock } from '../interfaces/monotonic-clock.interface.js';
import type { ProductCrawler } from '../interfaces/product-crawler.interface.js';
import type { Sleeper } from '../interfaces/sleeper.interface.js';
import { ProductCrawlRunner } from '../product-crawl-runner.js';
import type { RetryDelayPolicy } from '../resilience/interfaces/retry-delay-policy.interface.js';
import type { RunTrafficController } from '../resilience/interfaces/run-traffic-controller.interface.js';
import { defaultRetryPolicyOptions } from '../resilience/retry-policy-options.schema.js';
import { SelectiveRetryPolicy } from '../resilience/selective-retry-policy.js';
import type { ProductCrawlObservation } from '../../domain/product-crawl-observation.schema.js';
import type { ProductCrawlOutcome } from '../../domain/product-crawl-outcome.schema.js';
import type { ProductCrawlAttempt } from '../../domain/product-crawl-attempt.schema.js';
import type { RunTrafficProtectionState } from '../../domain/run-traffic-protection-state.schema.js';

class SequenceClock implements MonotonicClock {
  constructor(private readonly values: number[]) {}

  now(): number {
    const value = this.values.shift();
    if (value === undefined) {
      throw new Error('Clock value was not configured');
    }

    return value;
  }
}

class SequenceProductCrawler implements ProductCrawler {
  readonly calls: string[] = [];

  constructor(
    private readonly observations: Array<ProductCrawlObservation | null>,
  ) {}

  async execute(url: string): Promise<ProductCrawlObservation> {
    this.calls.push(url);
    const observation = this.observations.shift();

    if (observation === undefined) {
      throw new Error('Crawler observation was not configured');
    }

    if (observation === null) {
      throw new Error('Network failure');
    }

    return observation;
  }
}

class RecordingRunTrafficController implements RunTrafficController {
  acquisitions = 0;
  observations = 0;

  async acquire(): Promise<void> {
    this.acquisitions += 1;
  }

  observe(): void {
    this.observations += 1;
  }

  getState(): RunTrafficProtectionState {
    return {
      protectionSignals: 0,
      observationsInWindow: 0,
      pauseCount: 0,
      totalPauseMs: 0,
      pauseUntilEpochMs: null,
    };
  }
}

class FixedRetryDelayPolicy implements RetryDelayPolicy {
  calculate(): { durationMs: number; source: 'backoff' } {
    return { durationMs: 100, source: 'backoff' };
  }
}

class RecordingSleeper implements Sleeper {
  readonly durations: number[] = [];

  async sleep(durationMs: number): Promise<void> {
    this.durations.push(durationMs);
  }
}

const productUrl = 'https://example.com/product?item=1';
const successfulOutcome: ProductCrawlOutcome = {
  kind: 'success',
  result: {
    title: 'Product',
    normal_price: 'R$ 10,00',
    discount_price: null,
    product_url: productUrl,
    image_url: null,
    status: 'success',
    error_message: null,
  },
};

const successfulObservation: ProductCrawlObservation = {
  diagnostics: {
    requestedUrl: productUrl,
    finalUrl: productUrl,
    documentStatus: 200,
    itemResponseStatus: 200,
    itemResponseState: 'received',
    retryAfter: null,
  },
  outcome: successfulOutcome,
};

function createFailureObservation(
  code: 'NETWORK' | 'SERVER_ERROR' | 'UNAVAILABLE',
  retryable: boolean,
): ProductCrawlObservation {
  return {
    diagnostics: {
      requestedUrl: productUrl,
      finalUrl: productUrl,
      documentStatus: code === 'SERVER_ERROR' ? 503 : 200,
      itemResponseStatus: code === 'SERVER_ERROR' ? 503 : 200,
      itemResponseState: 'received',
      retryAfter: null,
    },
    outcome: {
      kind: 'failure',
      result: {
        title: null,
        normal_price: null,
        discount_price: null,
        product_url: productUrl,
        image_url: null,
        status: 'error',
        error_message: 'Failure',
      },
      error: { code, retryable, message: 'Failure' },
    },
  };
}

function createRetryPolicy(): SelectiveRetryPolicy {
  return new SelectiveRetryPolicy(defaultRetryPolicyOptions);
}

describe('ProductCrawlRunner', () => {
  it('records one successful attempt with deterministic duration', async () => {
    const crawler = new SequenceProductCrawler([successfulObservation]);
    const trafficController = new RecordingRunTrafficController();
    const sleeper = new RecordingSleeper();
    const runner = new ProductCrawlRunner(
      crawler,
      new SequenceClock([100, 125]),
      createRetryPolicy(),
      trafficController,
      new FixedRetryDelayPolicy(),
      sleeper,
    );

    const execution = await runner.execute(productUrl);

    expect(crawler.calls).toEqual([productUrl]);
    expect(trafficController.acquisitions).toBe(1);
    expect(execution).toEqual({
      totalDurationMs: 25,
      attempts: [
        {
          attemptNumber: 1,
          durationMs: 25,
          diagnostics: successfulObservation.diagnostics,
          retryDecision: { retry: false, reason: 'SUCCESS' },
          retryDelay: null,
          outcome: successfulOutcome,
        },
      ],
      outcome: successfulOutcome,
    });
  });

  it('retries a temporary failure and stops after recovery', async () => {
    const temporaryFailure = createFailureObservation('NETWORK', true);
    const crawler = new SequenceProductCrawler([
      temporaryFailure,
      successfulObservation,
    ]);
    const trafficController = new RecordingRunTrafficController();
    const sleeper = new RecordingSleeper();
    const runner = new ProductCrawlRunner(
      crawler,
      new SequenceClock([100, 120, 200, 230]),
      createRetryPolicy(),
      trafficController,
      new FixedRetryDelayPolicy(),
      sleeper,
    );

    const execution = await runner.execute(productUrl);

    expect(crawler.calls).toHaveLength(2);
    expect(trafficController.acquisitions).toBe(2);
    expect(sleeper.durations).toEqual([100]);
    expect(execution.totalDurationMs).toBe(150);
    expect(execution.attempts).toMatchObject([
      {
        attemptNumber: 1,
        durationMs: 20,
        retryDecision: { retry: true, reason: 'RETRY_ALLOWED' },
        retryDelay: { durationMs: 100, source: 'backoff' },
        outcome: { kind: 'failure', error: { code: 'NETWORK' } },
      },
      {
        attemptNumber: 2,
        durationMs: 30,
        retryDecision: { retry: false, reason: 'SUCCESS' },
        retryDelay: null,
        outcome: { kind: 'success' },
      },
    ]);
    expect(execution.outcome).toEqual(successfulOutcome);
  });

  it('does not retry a permanent failure', async () => {
    const permanentFailure = createFailureObservation('UNAVAILABLE', false);
    const crawler = new SequenceProductCrawler([permanentFailure]);
    const trafficController = new RecordingRunTrafficController();
    const sleeper = new RecordingSleeper();
    const runner = new ProductCrawlRunner(
      crawler,
      new SequenceClock([10, 15]),
      createRetryPolicy(),
      trafficController,
      new FixedRetryDelayPolicy(),
      sleeper,
    );

    const execution = await runner.execute(productUrl);

    expect(crawler.calls).toHaveLength(1);
    expect(trafficController.acquisitions).toBe(1);
    expect(sleeper.durations).toEqual([]);
    expect(execution.attempts[0]?.retryDecision).toEqual({
      retry: false,
      reason: 'NON_RETRYABLE_ERROR',
    });
  });

  it('stops a temporary failure at the maximum attempt count', async () => {
    const temporaryFailure = createFailureObservation('SERVER_ERROR', true);
    const crawler = new SequenceProductCrawler([
      temporaryFailure,
      temporaryFailure,
      temporaryFailure,
    ]);
    const trafficController = new RecordingRunTrafficController();
    const sleeper = new RecordingSleeper();
    const runner = new ProductCrawlRunner(
      crawler,
      new SequenceClock([0, 10, 20, 35, 40, 60]),
      createRetryPolicy(),
      trafficController,
      new FixedRetryDelayPolicy(),
      sleeper,
    );

    const execution = await runner.execute(productUrl);

    expect(crawler.calls).toHaveLength(3);
    expect(trafficController.acquisitions).toBe(3);
    expect(sleeper.durations).toEqual([100, 100]);
    expect(execution.totalDurationMs).toBe(245);
    expect(execution.attempts.map((attempt) => attempt.retryDecision)).toEqual([
      { retry: true, reason: 'RETRY_ALLOWED' },
      { retry: true, reason: 'RETRY_ALLOWED' },
      { retry: false, reason: 'ATTEMPT_LIMIT_REACHED' },
    ]);
    expect(execution.outcome).toMatchObject({
      kind: 'failure',
      error: { code: 'SERVER_ERROR', retryable: true },
    });
  });

  it('classifies unexpected exceptions on every attempt', async () => {
    const crawler = new SequenceProductCrawler([null, null, null]);
    const trafficController = new RecordingRunTrafficController();
    const sleeper = new RecordingSleeper();
    const runner = new ProductCrawlRunner(
      crawler,
      new SequenceClock([0, 5, 10, 20, 30, 45]),
      createRetryPolicy(),
      trafficController,
      new FixedRetryDelayPolicy(),
      sleeper,
    );

    const execution = await runner.execute(productUrl);

    expect(trafficController.acquisitions).toBe(3);
    expect(sleeper.durations).toEqual([100, 100]);
    expect(execution.attempts).toHaveLength(3);
    expect(execution.attempts[2]).toMatchObject({
      retryDecision: { retry: false, reason: 'ATTEMPT_LIMIT_REACHED' },
      outcome: {
        kind: 'failure',
        error: { code: 'NETWORK', retryable: true },
      },
    });
  });

  it('continues attempt numbering and awaits attempt observation', async () => {
    const crawler = new SequenceProductCrawler([successfulObservation]);
    const observedAttempts: ProductCrawlAttempt[] = [];
    const runner = new ProductCrawlRunner(
      crawler,
      new SequenceClock([100, 125]),
      createRetryPolicy(),
      new RecordingRunTrafficController(),
      new FixedRetryDelayPolicy(),
      new RecordingSleeper(),
    );

    const execution = await runner.execute(productUrl, {
      initialAttemptNumber: 2,
      attemptObserver: {
        async observe(attempt): Promise<void> {
          await Promise.resolve();
          observedAttempts.push(attempt);
        },
      },
    });

    expect(execution.attempts[0]?.attemptNumber).toBe(2);
    expect(observedAttempts).toEqual(execution.attempts);
  });
});
