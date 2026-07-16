import { describe, expect, it } from 'vitest';

import type { AttemptStartGate } from '../../../interfaces/attempt-start-gate.interface.js';
import { PassthroughRunTrafficController } from '../passthrough-run-traffic.controller.js';

class RecordingStartGate implements AttemptStartGate {
  acquireCount = 0;

  async acquire(): Promise<void> {
    this.acquireCount += 1;
  }
}

const blockedObservation = {
  diagnostics: {
    requestedUrl: 'https://example.com/product?item=1',
    finalUrl: 'https://example.com/product?item=1',
    documentStatus: 403,
    itemResponseStatus: null,
    itemResponseState: 'timed_out',
    retryAfter: null,
  },
  outcome: {
    kind: 'failure',
    result: {
      title: null,
      normal_price: null,
      discount_price: null,
      product_url: 'https://example.com/product?item=1',
      image_url: null,
      status: 'error',
      error_message: 'Product request blocked',
    },
    error: { code: 'BLOCKED', retryable: true, message: 'Product request blocked' },
  },
} as const;

describe('PassthroughRunTrafficController', () => {
  it('never pauses regardless of sustained blocking', async () => {
    const startGate = new RecordingStartGate();
    const controller = new PassthroughRunTrafficController(startGate);

    for (let index = 0; index < 50; index += 1) {
      controller.observe(structuredClone(blockedObservation));
      await controller.acquire();
    }

    expect(startGate.acquireCount).toBe(50);
    expect(controller.getState()).toEqual({
      protectionSignals: 0,
      observationsInWindow: 0,
      pauseCount: 0,
      totalPauseMs: 0,
      pauseUntilEpochMs: null,
    });
  });
});
