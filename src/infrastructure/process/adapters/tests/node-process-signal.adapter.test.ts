import { describe, expect, it } from 'vitest';

import { NodeProcessSignalAdapter } from '../node-process-signal.adapter.js';

describe('NodeProcessSignalAdapter', () => {
  it('registers and removes both supported process listeners', () => {
    const sigintBefore = process.listenerCount('SIGINT');
    const sigtermBefore = process.listenerCount('SIGTERM');
    const unsubscribe = new NodeProcessSignalAdapter().subscribe(() => {});

    expect(process.listenerCount('SIGINT')).toBe(sigintBefore + 1);
    expect(process.listenerCount('SIGTERM')).toBe(sigtermBefore + 1);

    unsubscribe();
    unsubscribe();

    expect(process.listenerCount('SIGINT')).toBe(sigintBefore);
    expect(process.listenerCount('SIGTERM')).toBe(sigtermBefore);
  });
});
