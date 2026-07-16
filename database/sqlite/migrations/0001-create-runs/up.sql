CREATE TABLE runs (
  id TEXT PRIMARY KEY,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  input_file TEXT NOT NULL,
  total_urls INTEGER NOT NULL DEFAULT 0 CHECK (total_urls >= 0),
  successes INTEGER NOT NULL DEFAULT 0 CHECK (successes >= 0),
  failures INTEGER NOT NULL DEFAULT 0 CHECK (failures >= 0),
  status TEXT NOT NULL CHECK (status IN ('running', 'completed', 'interrupted', 'failed'))
);
