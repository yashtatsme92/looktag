-- In-app feedback. No IP address and no cookie columns.
-- Rows older than 12 months are deleted when a new one is stored.

create table if not exists feedback (
  id           text primary key,
  type         text not null,
  message      text not null,
  page_url     text not null default '',
  app_version  text not null default '',
  app_commit   text not null default '',
  surface      text not null default '',
  user_agent   text not null default '',
  viewport     text not null default '',
  locale       text not null default '',
  user_id      text,
  username     text,
  reply_email  text,
  created_at   timestamptz not null default now()
);

create index if not exists feedback_created_idx on feedback (created_at);
