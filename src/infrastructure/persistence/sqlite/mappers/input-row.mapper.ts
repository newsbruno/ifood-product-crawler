import {
  inputRowRecordSchema,
  type InputRowRecord,
} from '../../../../domain/persistence/input-row-record.schema.js';
import {
  inputRowRowSchema,
  type InputRowRow,
} from '../schemas/input-row-row.schema.js';

export class InputRowMapper {
  toDomain(value: unknown): InputRowRecord {
    const row: InputRowRow = inputRowRowSchema.parse(value);

    return inputRowRecordSchema.parse({
      runId: row.run_id,
      rowNumber: row.row_number,
      rawUrl: row.raw_url,
      normalizedUrl: row.normalized_url,
      jobId: row.job_id,
      duplicateOfRowNumber: row.duplicate_of_row_number,
      createdAt: row.created_at,
    });
  }
}
