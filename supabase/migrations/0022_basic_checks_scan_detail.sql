-- With no malware scanner configured, the worker releases a file after its own size, SHA-256 and file-type
-- checks and records scan_detail = 'basic_checks' (see scripts/worker-core.mjs). Allow that value.
alter table public.evidence drop constraint if exists evidence_scan_detail_check;
alter table public.evidence add constraint evidence_scan_detail_check check (scan_detail is null or scan_detail in
  ('content_mismatch','integrity_mismatch','infected','scanner_unavailable','storage_missing','basic_checks'));
