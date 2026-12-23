-- Shop-click attribution + look views for Creator Insights.
-- No raw IPs or user ids of viewers are stored. Views keep only a SHA-256 of a
-- per-tab session id, scoped to a look and a day, for refresh dedupe.
create table if not exists shop_clicks (
  id                text primary key,
  look_id           text not null references looks(id) on delete cascade,
  piece_id          text not null,
  creator_user_id   text not null,
  retailer_domain   text,
  destination_url   text not null,
  source_surface    text not null default 'look_page'
                    check (source_surface in ('look_page', 'drawer', 'profile')),
  viewer_region     text,
  affiliate_network text,
  click_ref         text,
  created_at        timestamptz not null default now()
);
create index if not exists shop_clicks_creator_idx on shop_clicks (creator_user_id, created_at);
create index if not exists shop_clicks_look_piece_idx on shop_clicks (look_id, piece_id);

create table if not exists look_views (
  look_id      text not null references looks(id) on delete cascade,
  day          date not null default current_date,
  session_hash text not null,
  created_at   timestamptz not null default now(),
  primary key (look_id, day, session_hash)
);
