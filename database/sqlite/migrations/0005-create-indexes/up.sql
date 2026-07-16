CREATE INDEX jobs_run_status_idx ON jobs(run_id, status);
CREATE INDEX jobs_updated_at_idx ON jobs(updated_at);
CREATE INDEX jobs_url_hash_idx ON jobs(url_hash);
CREATE INDEX attempts_job_id_idx ON attempts(job_id);
CREATE INDEX attempts_error_code_idx ON attempts(error_code);
