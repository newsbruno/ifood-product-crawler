import { describe, expect, it } from 'vitest';

import { exportRunArgumentsSchema } from '../export-run-arguments.schema.js';

describe('exportRunArgumentsSchema', () => {
  it('accepts a persisted run and output directory', () => {
    expect(
      exportRunArgumentsSchema.parse({
        runId: '11111111-1111-4111-8111-111111111111',
        databasePath: 'data/crawler.sqlite',
        outputDirectory: 'data/output',
      }),
    ).toMatchObject({ outputDirectory: 'data/output' });
  });
});
