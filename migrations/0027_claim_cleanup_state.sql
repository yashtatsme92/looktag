-- Once cleanup starts, the claim may not be reissued even if deleting its
-- photos fails. A later cleanup run can retry the remaining work safely.
alter table look_claims add column if not exists cleanup_started_at timestamptz;
