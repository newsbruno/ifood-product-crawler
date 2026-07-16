CREATE TABLE attempts (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL,
  attempt_number INTEGER NOT NULL CHECK (attempt_number > 0),
  started_at TEXT NOT NULL,
  finished_at TEXT NOT NULL,
  duration_ms INTEGER NOT NULL CHECK (duration_ms >= 0),
  retry_delay_ms INTEGER CHECK (retry_delay_ms > 0),
  retry_delay_source TEXT CHECK (retry_delay_source IN ('backoff', 'retry_after')),
  requested_url TEXT NOT NULL,
  final_url TEXT,
  document_status INTEGER,
  item_response_status INTEGER,
  item_response_state TEXT NOT NULL CHECK (
    item_response_state IN ('not_started', 'not_expected', 'received', 'timed_out')
  ),
  retry_after TEXT,
  outcome_kind TEXT NOT NULL CHECK (outcome_kind IN ('success', 'failure')),
  error_code TEXT,
  error_message TEXT,
  retry_decision TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE,
  UNIQUE (job_id, attempt_number),
  CHECK (
    (retry_delay_ms IS NULL AND retry_delay_source IS NULL)
    OR
    (retry_delay_ms IS NOT NULL AND retry_delay_source IS NOT NULL)
  )
);
