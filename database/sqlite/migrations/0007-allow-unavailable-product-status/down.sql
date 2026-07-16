CREATE TABLE products_rebuilt (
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

INSERT INTO products_rebuilt
SELECT job_id, title, normal_price, discount_price, product_url, image_url,
       CASE WHEN status = 'unavailable' THEN 'error' ELSE status END,
       error_message, created_at, updated_at
FROM products;

DROP TABLE products;

ALTER TABLE products_rebuilt RENAME TO products;
