import { describe, expect, it } from 'vitest';

import { InputRowMapper } from '../input-row.mapper.js';

describe('InputRowMapper', () => {
  it('preserves duplicate-row traceability', () => {
    expect(new InputRowMapper().toDomain({
      run_id: '11111111-1111-4111-8111-111111111111',
      row_number: 3,
      raw_url: 'https://example.com/product?item=1',
      normalized_url: 'https://example.com/product?item=1',
      job_id: '22222222-2222-4222-8222-222222222222',
      duplicate_of_row_number: 2,
      created_at: '2026-07-13T12:00:00.000Z',
    })).toMatchObject({
      rowNumber: 3,
      duplicateOfRowNumber: 2,
    });
  });
});
