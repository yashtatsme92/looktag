-- User-generated content reports and blocks for App Store / Play UGC rules.
-- Purely additive. Safe to re-run.

create table if not exists ugc_reports (
  id                text primary key,
  reporter_user_id  text not null,
  target_type       text not null check (target_type in ('look', 'user')),
  target_id         text not null,
  reason            text not null,
  details           text not null default '',
  status            text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  created_at        timestamptz not null default now(),
  resolved_at       timestamptz,
  resolved_by       text
);

create index if not exists ugc_reports_status_created_idx
  on ugc_reports (status, created_at desc);

create index if not exists ugc_reports_target_idx
  on ugc_reports (target_type, target_id);

create index if not exists ugc_reports_reporter_created_idx
  on ugc_reports (reporter_user_id, created_at desc);

create table if not exists user_blocks (
  blocker_user_id  text not null,
  blocked_user_id  text not null,
  created_at       timestamptz not null default now(),
  primary key (blocker_user_id, blocked_user_id),
  check (blocker_user_id <> blocked_user_id)
);

create index if not exists user_blocks_blocked_idx
  on user_blocks (blocked_user_id);
