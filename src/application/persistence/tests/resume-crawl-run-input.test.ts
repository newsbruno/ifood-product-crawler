import { describe, expect, it } from 'vitest';

import { resumeCrawlRunInputSchema } from '../schemas/resume-crawl-run-input.schema.js';

const validInput = {
  runId: '11111111-1111-4111-8111-111111111111',
  staleBefore: '2026-07-13T12:05:00.000Z',
  resumedAt: '2026-07-13T12:10:00.000Z',
};

describe('resumeCrawlRunInputSchema', () => {
  it('accepts an ordered stale cutoff and resume time', () => {
    expect(resumeCrawlRunInputSchema.parse(validInput)).toEqual(validInput);
  });

  it('rejects a resume time before the stale cutoff', () => {
    expect(() =>
      resumeCrawlRunInputSchema.parse({
        ...validInput,
        resumedAt: '2026-07-13T12:04:59.000Z',
      }),
    ).toThrow('Resume time cannot precede the stale-job cutoff.');
  });
});
