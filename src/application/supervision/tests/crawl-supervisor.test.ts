import { describe, expect, it } from 'vitest';

import type { Sleeper } from '../../interfaces/sleeper.interface.js';
import type { BlockClearanceProbe } from '../interfaces/block-clearance-probe.interface.js';
import type { SupervisedCrawlRunner } from '../interfaces/supervised-crawl-runner.interface.js';
import type { SupervisorReporter } from '../interfaces/supervisor-reporter.interface.js';
import type { SupervisedCrawlCycleOutcome } from '../schemas/supervised-crawl-cycle-outcome.schema.js';
import { CrawlSupervisor } from '../crawl-supervisor.js';

const runId = '11111111-1111-4111-8111-111111111111';

class ScriptedRunner implements SupervisedCrawlRunner {
  resumeCalls = 0;
  finalizeCalls = 0;

  constructor(
    private readonly startOutcome: SupervisedCrawlCycleOutcome,
    private readonly resumeOutcomes: SupervisedCrawlCycleOutcome[],
    private readonly finalizeOutcome: SupervisedCrawlCycleOutcome | null = null,
  ) {}

  async start(): Promise<SupervisedCrawlCycleOutcome> {
    return this.startOutcome;
  }

  async resume(): Promise<SupervisedCrawlCycleOutcome> {
    const outcome = this.resumeOutcomes[this.resumeCalls];
    this.resumeCalls += 1;
    if (outcome === undefined) {
      throw new Error('Unexpected resume call');
    }
    return outcome;
  }

  async finalize(): Promise<SupervisedCrawlCycleOutcome> {
    this.finalizeCalls += 1;
    if (this.finalizeOutcome === null) {
      throw new Error('Unexpected finalize call');
    }
    return this.finalizeOutcome;
  }
}

class RecordingSleeper implements Sleeper {
  readonly durations: number[] = [];

  async sleep(durationMs: number): Promise<void> {
    this.durations.push(durationMs);
  }
}

class RecordingReporter implements SupervisorReporter {
  readonly messages: string[] = [];

  report(message: string): void {
    this.messages.push(message);
  }
}

class ScriptedProbe implements BlockClearanceProbe {
  calls = 0;

  constructor(private readonly results: boolean[]) {}

  async isClear(): Promise<boolean> {
    const result = this.results[this.calls] ?? false;
    this.calls += 1;
    return result;
  }
}

describe('CrawlSupervisor', () => {
  it('returns completed without cooldown when the first run finishes', async () => {
    const runner = new ScriptedRunner({ status: 'completed', runId }, []);
    const sleeper = new RecordingSleeper();

    const result = await new CrawlSupervisor(runner, sleeper, {
      cooldownMs: 1000,
      maxCycles: 3,
    }).run();

    expect(result).toEqual({ status: 'completed', cycles: 0, runId });
    expect(sleeper.durations).toEqual([]);
    expect(runner.resumeCalls).toBe(0);
  });

  it('cools down and resumes until the run completes', async () => {
    const runner = new ScriptedRunner({ status: 'blocked', runId }, [
      { status: 'blocked', runId },
      { status: 'completed', runId },
    ]);
    const sleeper = new RecordingSleeper();

    const result = await new CrawlSupervisor(runner, sleeper, {
      cooldownMs: 5000,
      maxCycles: 5,
    }).run();

    expect(result).toEqual({ status: 'completed', cycles: 2, runId });
    expect(sleeper.durations).toEqual([5000, 5000]);
    expect(runner.resumeCalls).toBe(2);
  });

  it('finalizes the run with a continue pass when cycles run out', async () => {
    const runner = new ScriptedRunner(
      { status: 'blocked', runId },
      [{ status: 'blocked', runId }],
      { status: 'completed', runId },
    );
    const sleeper = new RecordingSleeper();

    const result = await new CrawlSupervisor(runner, sleeper, {
      cooldownMs: 1000,
      maxCycles: 1,
    }).run();

    expect(result).toEqual({ status: 'finalized', cycles: 1, runId });
    expect(runner.resumeCalls).toBe(1);
    expect(runner.finalizeCalls).toBe(1);
  });

  it('reports exhausted when the final pass cannot complete the run', async () => {
    const runner = new ScriptedRunner(
      { status: 'blocked', runId },
      [],
      { status: 'blocked', runId },
    );

    const result = await new CrawlSupervisor(runner, new RecordingSleeper(), {
      cooldownMs: 1000,
      maxCycles: 0,
    }).run();

    expect(result).toEqual({ status: 'exhausted', cycles: 0, runId });
    expect(runner.finalizeCalls).toBe(1);
  });

  it('finalizes before sleeping when the time budget would be exceeded', async () => {
    const runner = new ScriptedRunner(
      { status: 'blocked', runId },
      [],
      { status: 'completed', runId },
    );
    const sleeper = new RecordingSleeper();
    let nowMs = 0;
    const clock = { now: () => (nowMs += 1000) };

    const result = await new CrawlSupervisor(
      runner,
      sleeper,
      { cooldownMs: 3_600_000, maxCycles: 12, budgetMs: 1_800_000 },
      null,
      null,
      clock,
    ).run();

    expect(result).toEqual({ status: 'finalized', cycles: 0, runId });
    expect(sleeper.durations).toEqual([]);
    expect(runner.finalizeCalls).toBe(1);
  });

  it('does not resume while the clearance probe still reports a block', async () => {
    const runner = new ScriptedRunner({ status: 'blocked', runId }, [
      { status: 'completed', runId },
    ]);
    const sleeper = new RecordingSleeper();
    const probe = new ScriptedProbe([false, true]);

    const result = await new CrawlSupervisor(
      runner,
      sleeper,
      { cooldownMs: 1000, maxCycles: 5 },
      probe,
    ).run();

    expect(result).toEqual({ status: 'completed', cycles: 2, runId });
    expect(probe.calls).toBe(2);
    expect(runner.resumeCalls).toBe(1);
    expect(sleeper.durations).toEqual([1000, 1000]);
  });

  it('reports each cooldown decision', async () => {
    const runner = new ScriptedRunner({ status: 'blocked', runId }, [
      { status: 'completed', runId },
    ]);
    const reporter = new RecordingReporter();

    await new CrawlSupervisor(
      runner,
      new RecordingSleeper(),
      { cooldownMs: 2000, maxCycles: 3 },
      null,
      reporter,
    ).run();

    expect(reporter.messages.length).toBeGreaterThan(0);
    expect(reporter.messages[0]).toContain('Cooldown 2s');
  });

  it('reports stopped when a run is interrupted by a signal', async () => {
    const runner = new ScriptedRunner({ status: 'stopped', runId }, []);

    const result = await new CrawlSupervisor(runner, new RecordingSleeper(), {
      cooldownMs: 1000,
      maxCycles: 3,
    }).run();

    expect(result).toEqual({ status: 'stopped', cycles: 0, runId });
  });
});
