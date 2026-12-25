-- Optional public profile links. Instagram is a username, not an OAuth connection.
-- link_url is the single external website. Both stay empty until the creator sets them.
alter table profiles add column if not exists link_url text not null default '';
alter table profiles add column if not exists instagram_handle text not null default '';
