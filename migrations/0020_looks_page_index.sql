-- Keyset pages of the public feed: published looks, newest first, id as the tiebreaker.
create index if not exists looks_published_created_id_idx
  on looks (published, created_at desc, id desc);
