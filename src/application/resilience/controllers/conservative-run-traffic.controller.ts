import type { EpochClock } from '../../interfaces/epoch-clock.interface.js';
import type { AttemptStartGate } from '../../interfaces/attempt-start-gate.interface.js';
import type { Sleeper } from '../../interfaces/sleeper.interface.js';
import type { ProductCrawlObservation } from '../../../domain/product-crawl-observation.schema.js';
import {
  runTrafficProtectionStateSchema,
  type RunTrafficProtectionState,
} from '../../../domain/run-traffic-protection-state.schema.js';
import type { RunTrafficController } from '../interfaces/run-traffic-controller.interface.js';
import {
  runTrafficProtectionOptionsSchema,
  type RunTrafficProtectionOptions,
  type RunTrafficProtectionOptionsInput,
} from '../run-traffic-protection-options.schema.js';

export class ConservativeRunTrafficController implements RunTrafficController {
  private readonly options: RunTrafficProtectionOptions;
  private readonly recentSignals: boolean[] = [];
  private readonly sustainedSignals: boolean[] = [];
  private pauseCount = 0;
  private totalPauseMs = 0;
  private pauseUntilEpochMs: number | null = null;
  private sustainedBlockNotified = false;

  constructor(
    options: RunTrafficProtectionOptionsInput,
    private readonly startGate: AttemptStartGate,
    private readonly sleeper: Sleeper,
    private readonly epochClock: EpochClock,
    private readonly onSustainedBlock: () => void = () => {},
  ) {
    this.options = runTrafficProtectionOptionsSchema.parse(options);
  }

  async acquire(): Promise<void> {
    await this.waitForCooldown();
    await this.startGate.acquire();
  }

  observe(observation: ProductCrawlObservation): void {
    const isSignal = this.isProtectionSignal(observation);
    this.trackSustainedSignal(isSignal);

    this.recentSignals.push(isSignal);
    if (this.recentSignals.length > this.options.observationWindowSize) {
      this.recentSignals.shift();
    }

    const signalCount = this.countProtectionSignals();
    if (signalCount < this.options.signalThreshold) {
      return;
    }

    const cooldownMs = Math.min(
      this.options.baseCooldownMs * 2 ** this.pauseCount,
      this.options.maximumCooldownMs,
    );
    const now = this.epochClock.now();
    const currentPauseUntil = Math.max(this.pauseUntilEpochMs ?? now, now);
    this.pauseUntilEpochMs = currentPauseUntil + cooldownMs;
    this.pauseCount += 1;
    this.totalPauseMs += cooldownMs;
    this.recentSignals.length = 0;
  }

  getState(): RunTrafficProtectionState {
    const pauseUntilEpochMs =
      this.pauseUntilEpochMs !== null &&
      this.pauseUntilEpochMs > this.epochClock.now()
        ? this.pauseUntilEpochMs
        : null;

    return runTrafficProtectionStateSchema.parse({
      protectionSignals: this.countProtectionSignals(),
      observationsInWindow: this.recentSignals.length,
      pauseCount: this.pauseCount,
      totalPauseMs: this.totalPauseMs,
      pauseUntilEpochMs,
    });
  }

  private async waitForCooldown(): Promise<void> {
    while (this.pauseUntilEpochMs !== null) {
      const remainingMs = this.pauseUntilEpochMs - this.epochClock.now();
      if (remainingMs <= 0) {
        this.pauseUntilEpochMs = null;
        return;
      }

      await this.sleeper.sleep(remainingMs);
    }
  }

  private trackSustainedSignal(isSignal: boolean): void {
    this.sustainedSignals.push(isSignal);
    if (this.sustainedSignals.length > this.options.sustainedBlockWindowSize) {
      this.sustainedSignals.shift();
    }

    if (this.sustainedBlockNotified) {
      return;
    }

    const blockCount = this.sustainedSignals.filter(Boolean).length;
    if (blockCount >= this.options.sustainedBlockThreshold) {
      this.sustainedBlockNotified = true;
      this.onSustainedBlock();
    }
  }

  private isProtectionSignal(observation: ProductCrawlObservation): boolean {
    return (
      observation.outcome.kind === 'failure' &&
      ['BLOCKED', 'RATE_LIMITED'].includes(observation.outcome.error.code)
    );
  }

  private countProtectionSignals(): number {
    return this.recentSignals.filter(Boolean).length;
  }
}
