CREATE TABLE input_rows (
  run_id TEXT NOT NULL,
  row_number INTEGER NOT NULL CHECK (row_number > 0),
  raw_url TEXT NOT NULL,
  normalized_url TEXT,
  job_id TEXT NOT NULL,
  duplicate_of_row_number INTEGER,
  created_at TEXT NOT NULL,
  PRIMARY KEY (run_id, row_number),
  FOREIGN KEY (run_id) REFERENCES runs(id) ON DELETE CASCADE,
  FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE
);

CREATE INDEX input_rows_job_id_idx ON input_rows(job_id);
