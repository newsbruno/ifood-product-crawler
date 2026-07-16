# SQLite Migrations

Each migration has one numbered directory and is applied in ascending order.

```text
0001-create-runs/
  migration.json
  up.sql
  down.sql
```

Rules:

- versions start at 1 and remain sequential;
- directory prefixes contain four digits;
- `migration.json` contains the matching version and kebab-case name;
- `up.sql` contains one forward-only schema change;
- `down.sql` documents the inverse change;
- applied migrations must never be edited;
- a schema change always creates a new migration directory.

Commands:

```bash
npm run db:status -- [database-path] [migrations-path]
npm run db:migrate -- [database-path] [migrations-path]
```

The migration runner stores the SHA-256 checksum of every applied `up.sql` file and rejects later modifications.

The current schema separates unique crawl jobs from original input rows. `jobs` stores one unit of browser work, while `input_rows` preserves every spreadsheet row and maps duplicates back to the shared job.
