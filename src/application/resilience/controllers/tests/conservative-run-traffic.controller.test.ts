import { describe, expect, it } from 'vitest';

import type { AttemptStartGate } from '../../../interfaces/attempt-start-gate.interface.js';
import type { EpochClock } from '../../../interfaces/epoch-clock.interface.js';
import type { Sleeper } from '../../../interfaces/sleeper.interface.js';
import type { ProductCrawlObservation } from '../../../../domain/product-crawl-observation.schema.js';
import { ConservativeRunTrafficController } from '../conservative-run-traffic.controller.js';

class MutableEpochClock implements EpochClock {
  constructor(private value: number) {}

  now(): number {
    return this.value;
  }

  advance(durationMs: number): void {
    this.value += durationMs;
  }
}

class RecordingSleeper implements Sleeper {
  readonly durations: number[] = [];

  constructor(private readonly clock: MutableEpochClock) {}

  async sleep(durationMs: number): Promise<void> {
    this.durations.push(durationMs);
    this.clock.advance(durationMs);
  }
}

class RecordingStartGate implements AttemptStartGate {
  acquisitions = 0;

  async acquire(): Promise<void> {
    this.acquisitions += 1;
  }
}

const productUrl = 'https://example.com/product?item=1';

function createObservation(
  code: 'BLOCKED' | 'RATE_LIMITED' | 'NETWORK' | null,
): ProductCrawlObservation {
  if (code === null) {
    return {
      diagnostics: {
        requestedUrl: productUrl,
        finalUrl: productUrl,
        documentStatus: 200,
        itemResponseStatus: 200,
        itemResponseState: 'received',
        retryAfter: null,
      },
      outcome: {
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
      },
    };
  }

  return {
    diagnostics: {
      requestedUrl: productUrl,
      finalUrl: productUrl,
      documentStatus: 200,
      itemResponseStatus: code === 'RATE_LIMITED' ? 429 : 403,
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
      error: {
        code,
        retryable: true,
        message: 'Failure',
      },
    },
  };
}

function createController() {
  const clock = new MutableEpochClock(1_000);
  const sleeper = new RecordingSleeper(clock);
  const startGate = new RecordingStartGate();
  const controller = new ConservativeRunTrafficController(
    {
      observationWindowSize: 10,
      signalThreshold: 3,
      baseCooldownMs: 60_000,
      maximumCooldownMs: 300_000,
    },
    startGate,
    sleeper,
    clock,
  );

  return { clock, sleeper, startGate, controller };
}

describe('ConservativeRunTrafficController', () => {
  it('pauses future attempts after protection signals in a moving window', async () => {
    const { controller, sleeper, startGate } = createController();

    controller.observe(createObservation('BLOCKED'));
    controller.observe(createObservation(null));
    controller.observe(createObservation('RATE_LIMITED'));
    controller.observe(createObservation(null));
    controller.observe(createObservation('BLOCKED'));

    expect(controller.getState()).toEqual({
      protectionSignals: 0,
      observationsInWindow: 0,
      pauseCount: 1,
      totalPauseMs: 60_000,
      pauseUntilEpochMs: 61_000,
    });

    await controller.acquire();

    expect(sleeper.durations).toEqual([60_000]);
    expect(startGate.acquisitions).toBe(1);
    expect(controller.getState().pauseUntilEpochMs).toBeNull();
  });

  it('retains recent signals when ordinary outcomes are interleaved', () => {
    const { controller } = createController();

    controller.observe(createObservation('BLOCKED'));
    controller.observe(createObservation(null));
    controller.observe(createObservation('BLOCKED'));

    expect(controller.getState()).toMatchObject({
      protectionSignals: 2,
      observationsInWindow: 3,
      pauseCount: 0,
    });
  });

  it('drops signals that leave the observation window', () => {
    const { controller } = createController();

    controller.observe(createObservation('BLOCKED'));
    for (let index = 0; index < 10; index += 1) {
      controller.observe(createObservation(null));
    }

    expect(controller.getState()).toMatchObject({
      protectionSignals: 0,
      observationsInWindow: 10,
      pauseCount: 0,
    });
  });

  it('does not treat other retryable errors as protection signals', () => {
    const { controller } = createController();

    controller.observe(createObservation('NETWORK'));

    expect(controller.getState().protectionSignals).toBe(0);
  });

  it('increases cooldown when protection signals return after a pause', () => {
    const { controller } = createController();

    controller.observe(createObservation('BLOCKED'));
    controller.observe(createObservation('BLOCKED'));
    controller.observe(createObservation('BLOCKED'));

    for (let index = 0; index < 5; index += 1) {
      controller.observe(createObservation('BLOCKED'));
    }

    expect(controller.getState()).toEqual({
      protectionSignals: 2,
      observationsInWindow: 2,
      pauseCount: 2,
      totalPauseMs: 180_000,
      pauseUntilEpochMs: 181_000,
    });
  });

  it('validates controller configuration', () => {
    const { clock, sleeper, startGate } = createController();

    expect(
      () =>
        new ConservativeRunTrafficController(
          {
            observationWindowSize: 3,
            signalThreshold: 4,
            baseCooldownMs: 60_000,
            maximumCooldownMs: 300_000,
          },
          startGate,
          sleeper,
          clock,
        ),
    ).toThrow();
  });

  it('notifies once when sustained blocking crosses the threshold', () => {
    const clock = new MutableEpochClock(1_000);
    const sleeper = new RecordingSleeper(clock);
    const startGate = new RecordingStartGate();
    let notifications = 0;
    const controller = new ConservativeRunTrafficController(
      {
        observationWindowSize: 10,
        signalThreshold: 10,
        baseCooldownMs: 60_000,
        maximumCooldownMs: 300_000,
        sustainedBlockWindowSize: 6,
        sustainedBlockThreshold: 4,
      },
      startGate,
      sleeper,
      clock,
      () => {
        notifications += 1;
      },
    );

    for (let index = 0; index < 3; index += 1) {
      controller.observe(createObservation('BLOCKED'));
    }
    expect(notifications).toBe(0);

    controller.observe(createObservation('BLOCKED'));
    expect(notifications).toBe(1);

    controller.observe(createObservation('BLOCKED'));
    controller.observe(createObservation('BLOCKED'));
    expect(notifications).toBe(1);
  });

  it('does not notify sustained blocking for non-protection outcomes', () => {
    const clock = new MutableEpochClock(1_000);
    const sleeper = new RecordingSleeper(clock);
    const startGate = new RecordingStartGate();
    let notifications = 0;
    const controller = new ConservativeRunTrafficController(
      {
        observationWindowSize: 10,
        signalThreshold: 10,
        baseCooldownMs: 60_000,
        maximumCooldownMs: 300_000,
        sustainedBlockWindowSize: 5,
        sustainedBlockThreshold: 3,
      },
      startGate,
      sleeper,
      clock,
      () => {
        notifications += 1;
      },
    );

    for (let index = 0; index < 5; index += 1) {
      controller.observe(createObservation('NETWORK'));
      controller.observe(createObservation(null));
    }

    expect(notifications).toBe(0);
  });
});
