create table if not exists look_piece_daily_stats (
  look_id text not null references looks(id) on delete cascade,
  piece_id text not null,
  day date not null default current_date,
  views integer not null default 0,
  saves integer not null default 0,
  clicks integer not null default 0,
  primary key (look_id, piece_id, day)
);

create table if not exists look_piece_view_dedup (
  look_id text not null references looks(id) on delete cascade,
  piece_id text not null,
  day date not null default current_date,
  visitor_hash text not null,
  primary key (look_id, piece_id, day, visitor_hash)
);
create index if not exists look_piece_daily_stats_owner_idx
  on look_piece_daily_stats (look_id, day desc);
