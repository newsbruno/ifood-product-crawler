CREATE TABLE products (
  job_id TEXT PRIMARY KEY,
  title TEXT,
  normal_price TEXT,
  discount_price TEXT,
  product_url TEXT NOT NULL,
  image_url TEXT,
  status TEXT NOT NULL CHECK (status IN ('success', 'error')),
  error_message TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE
);
