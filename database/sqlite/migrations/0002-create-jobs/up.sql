CREATE TABLE jobs (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL,
  row_number INTEGER NOT NULL CHECK (row_number > 0),
  raw_url TEXT NOT NULL,
  normalized_url TEXT,
  url_hash TEXT NOT NULL,
  status TEXT NOT NULL CHECK (
    status IN ('pending', 'processing', 'success', 'failed_retryable', 'failed_permanent')
  ),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_error_code TEXT,
  last_error_message TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (run_id) REFERENCES runs(id) ON DELETE CASCADE,
  UNIQUE (run_id, row_number),
  UNIQUE (run_id, url_hash)
);
