-- A single serialized namespace protects creators, Houses, reservations and holds.
create table username_settings (id text primary key, hold_days integer, cooldown_days integer not null check (cooldown_days between 0 and 90), check (hold_days is null or hold_days in (30,90,365)));
insert into username_settings values ('default', 90, 30);
create table username_reserved (name text primary key, key text not null unique, locked boolean not null default false);
insert into username_reserved (name, key, locked)
select n, regexp_replace(n, '[._-]', '', 'g'), true from unnest(array['admin','api','you','create','houses','house','look','looks','login','logout','signup','settings','privacy','terms','about','help','rank','share','storage','sitemap','robots','assets','static','looktag','thelooktag','official','support','team','staff','grok','null','creator','editorial','me','profile','studio']) n;
create table username_namespace (key text primary key, handle text not null, kind text not null, owner_id text, expires_at timestamptz);
create table username_redirects (old_handle text primary key, user_id text, expires_at timestamptz);
create table username_audit (id bigserial primary key, action text not null, old_handle text, new_handle text, user_id text, actor_id text, reason text, created_at timestamptz not null default now(), expires_at timestamptz);
alter table profiles add column username_changed_at timestamptz;
alter table profiles add column username_notice boolean not null default false;
alter table profiles add column username_prompt_done boolean not null default false;
alter table profiles add column disabled boolean not null default false;

create function username_key(s text) returns text language sql immutable strict as $$ select regexp_replace(lower(s), '[._-]', '', 'g') $$;
create function username_valid(s text) returns boolean language sql immutable strict as $$ select s ~ '^[a-z][a-z0-9]*([._-][a-z0-9]+)*$' and length(s) between 3 and 24 and username_key(s) !~ '(fuck|shit|cunt|nigger|faggot)' $$;
create function username_default(n text) returns text language plpgsql as $$
declare base text; candidate text; i integer := 1;
begin
  base := case when coalesce(n,'') like '%@%' then '' else regexp_replace(lower(coalesce(n,'')), '[^a-z0-9]+', '', 'g') end;
  base := regexp_replace(base, '^[^a-z]+', '');
  if length(base) < 3 or not username_valid(left(base,24)) then base := 'creator'; end if;
  loop
    candidate := left(base, 24 - length(case when i = 1 then '' else i::text end)) || case when i = 1 then '' else i::text end;
    if username_valid(candidate) and not exists(select 1 from username_reserved where key = username_key(candidate)) and not exists(select 1 from username_namespace where key = username_key(candidate) and (kind <> 'hold' or expires_at is null or expires_at > now())) then return candidate; end if;
    i := i + 1;
  end loop;
end $$;

-- Houses win; their corresponding profile rows are intentionally not creator claims.
insert into username_namespace(key,handle,kind,owner_id)
select distinct on (username_key(handle)) username_key(handle), lower(handle), 'house', id from fashion_labels order by username_key(handle), id;
insert into username_namespace(key,handle,kind,owner_id)
select username_key(seed.handle), seed.handle, 'house', seed.id
from (values
  ('label-atelier-noir','ateliernoir'), ('label-salt-loom','saltloom'),
  ('label-press-line','pressline'), ('label-sunday-studio','sundaystudio'),
  ('label-halvard-dune','halvarddune'), ('label-fernhollow','fernhollow'),
  ('label-maison-calve','maisoncalve'), ('label-casimir-noon','casimirnoon'),
  ('label-nordmark-knit','nordmarkknit'), ('label-ashby-reed','ashbyreed'),
  ('label-baltic-hem','baltichem'), ('label-thistlewick','thistlewick'),
  ('label-stein-binder','steinbinder'), ('label-allee-cloth','alleecloth'),
  ('label-casa-velato','casavelato')
) as seed(id,handle)
where not exists(select 1 from fashion_labels where id=seed.id)
on conflict (key) do nothing;
create temporary table username_migration_profiles on commit drop as
select * from profiles where not exists (select 1 from fashion_labels f where f.id = profiles.user_id);
update profiles set handle = '~migration~' || md5(user_id)
where user_id in (select user_id from username_migration_profiles);
insert into username_namespace(key,handle,kind,owner_id)
select distinct on (username_key(handle)) username_key(handle), lower(handle), 'profile', user_id
from username_migration_profiles
where username_valid(lower(handle)) and not exists(select 1 from username_reserved where key=username_key(handle))
order by username_key(handle), created_at, user_id
on conflict (key) do nothing;
do $$
declare p record; next_handle text; why text; expiry timestamptz; days integer;
begin
  select hold_days into days from username_settings where id='default';
  for p in select * from username_migration_profiles
    order by case when username_valid(lower(handle)) then 0 else 1 end, created_at, user_id loop
    why := null;
    if not username_valid(lower(p.handle)) then why := 'invalid';
    elsif exists(select 1 from username_reserved where key = username_key(p.handle)) then why := 'reserved';
    elsif exists(select 1 from username_namespace where key = username_key(p.handle) and (kind <> 'profile' or owner_id <> p.user_id)) then why := 'conflict'; end if;
    if why is not null then
      next_handle := username_default(p.display_name);
      update profiles set handle = next_handle, username_notice = true where user_id = p.user_id;
      expiry := case when days is null then null else now() + make_interval(days => days) end;
      insert into username_redirects values (lower(p.handle), p.user_id, expiry) on conflict do nothing;
      if not exists(select 1 from username_namespace where key = username_key(p.handle)) then
        insert into username_namespace values (username_key(p.handle), lower(p.handle), 'hold', p.user_id, expiry) on conflict do nothing;
      end if;
      insert into username_audit(action,old_handle,new_handle,user_id,reason,expires_at) values ('reassignment',p.handle,next_handle,p.user_id,why,expiry);
    else
      next_handle := lower(p.handle);
      update profiles set handle = next_handle where user_id = p.user_id;
    end if;
    insert into username_namespace values (username_key(next_handle), next_handle, 'profile', p.user_id, null) on conflict (key) do nothing;
  end loop;
end $$;

create function username_profile_guard() returns trigger language plpgsql as $$
declare expiry timestamptz; days integer; cool integer; held username_namespace%rowtype;
begin
  perform 1 from username_settings where id='default' for update;
  if tg_op = 'DELETE' then
    if exists(select 1 from username_namespace where key=username_key(old.handle) and kind='profile' and owner_id=old.user_id) then
      select hold_days into days from username_settings where id='default';
      expiry := case when days is null then null else now() + make_interval(days => days) end;
      update username_namespace set kind='hold', owner_id=null, expires_at=expiry where key=username_key(old.handle);
      insert into username_redirects values (lower(old.handle), null, expiry) on conflict (old_handle) do update set user_id=null, expires_at=excluded.expires_at;
      update username_redirects set user_id=null where user_id=old.user_id;
      insert into username_audit(action,old_handle,user_id,expires_at) values ('delete',old.handle,old.user_id,expiry);
    end if;
    return old;
  end if;
  if exists(select 1 from fashion_labels where id=new.user_id) then return new; end if;
  new.handle := lower(new.handle);
  if tg_op = 'INSERT' and exists(select 1 from profiles where user_id=new.user_id) then return new; end if;
  if tg_op = 'UPDATE' and new.handle = old.handle then return new; end if;
  if not username_valid(new.handle) or exists(select 1 from username_reserved where key=username_key(new.handle)) then raise exception 'username_invalid' using errcode='23514'; end if;
  if tg_op = 'UPDATE' then
    select cooldown_days into cool from username_settings where id='default';
    if old.username_changed_at is not null and old.username_changed_at + make_interval(days => cool) > now() then raise exception 'username_cooldown' using errcode='23514'; end if;
  end if;
  select * into held from username_namespace where key=username_key(new.handle);
  if found then
    if held.kind='hold' and held.expires_at is not null and held.expires_at <= now() then
      delete from username_namespace where key=held.key;
      delete from username_redirects where username_key(old_handle)=held.key and expires_at is not null and expires_at <= now();
    else raise exception 'username_taken' using errcode='23505'; end if;
  end if;
  if tg_op = 'UPDATE' then
    select hold_days into days from username_settings where id='default';
    expiry := case when days is null then null else now()+make_interval(days => days) end;
    update username_namespace set kind='hold',expires_at=expiry where key=username_key(old.handle) and kind='profile' and owner_id=old.user_id;
    insert into username_redirects values (lower(old.handle),old.user_id,expiry) on conflict (old_handle) do update set user_id=excluded.user_id,expires_at=excluded.expires_at;
    new.username_changed_at := now();
    insert into username_audit(action,old_handle,new_handle,user_id,expires_at) values ('rename',old.handle,new.handle,new.user_id,expiry);
  end if;
  insert into username_namespace values(username_key(new.handle),new.handle,'profile',new.user_id,null);
  return new;
end $$;
create trigger username_profile_guard before insert or update of handle or delete on profiles for each row execute function username_profile_guard();
create function username_delete_user() returns trigger language plpgsql as $$
begin
  delete from looks where user_id=old.id;
  delete from profiles where user_id=old.id;
  return old;
end $$;
create trigger username_delete_user after delete on "user" for each row execute function username_delete_user();
create function username_house_guard() returns trigger language plpgsql as $$
declare held username_namespace%rowtype;
begin
  perform 1 from username_settings where id='default' for update;
  if tg_op='DELETE' then delete from username_namespace where kind='house' and owner_id=old.id; return old; end if;
  if tg_op='INSERT' and exists(select 1 from fashion_labels where id=new.id) then return new; end if;
  if tg_op='UPDATE' and lower(new.handle)=lower(old.handle) then return new; end if;
  select * into held from username_namespace where key=username_key(new.handle);
  if found then
    if held.kind='house' and held.owner_id=new.id then
      return new;
    elsif held.kind='hold' and held.expires_at is not null and held.expires_at <= now() then
      delete from username_namespace where key=held.key;
      delete from username_redirects where username_key(old_handle)=held.key and expires_at is not null and expires_at <= now();
    else raise exception 'username_taken' using errcode='23505'; end if;
  end if;
  if exists(select 1 from username_reserved where key=username_key(new.handle)) then raise exception 'username_invalid' using errcode='23514'; end if;
  if tg_op='UPDATE' then delete from username_namespace where kind='house' and owner_id=old.id; end if;
  insert into username_namespace values(username_key(new.handle),lower(new.handle),'house',new.id,null);
  return new;
end $$;
create trigger username_house_guard before insert or update of handle or delete on fashion_labels for each row execute function username_house_guard();

create function username_save_profile(uid text, display text, preferred text, city_value text, bio_value text) returns void language plpgsql as $$
declare p profiles%rowtype; chosen text;
begin
  perform 1 from username_settings where id='default' for update;
  select * into p from profiles where user_id=uid;
  if not found then
    chosen := coalesce(nullif(preferred,''), username_default(display));
    insert into profiles(user_id,display_name,handle,city,bio) values(uid,display,chosen,coalesce(city_value,''),coalesce(bio_value,''));
  else
    update profiles set display_name=display, handle=coalesce(nullif(preferred,''),p.handle),
      city=coalesce(city_value,p.city), bio=coalesce(bio_value,p.bio) where user_id=uid;
  end if;
end $$;

create function username_save_seed_profile(uid text, display text, preferred text) returns void language plpgsql as $$
begin
  perform 1 from username_settings where id='default' for update;
  if not username_valid(preferred) or exists(select 1 from username_reserved where key=username_key(preferred))
    or exists(select 1 from username_namespace where key=username_key(preferred) and (kind <> 'hold' or expires_at is null or expires_at > now()))
  then preferred := null; end if;
  perform username_save_profile(uid, display, preferred, '', '');
end $$;

create function username_force_rename(uid text, actor text) returns void language plpgsql as $$
declare p profiles%rowtype; next_handle text;
begin
  perform 1 from username_settings where id='default' for update;
  select * into p from profiles where user_id=uid and not exists(select 1 from fashion_labels where id=uid);
  if not found then raise exception 'username_not_found' using errcode='23514'; end if;
  next_handle := username_default(p.display_name);
  update profiles set username_changed_at=null where user_id=uid;
  update profiles set handle=next_handle, username_notice=true where user_id=uid;
  update profiles set username_changed_at=null where user_id=uid;
  update username_audit set action='force_rename',actor_id=actor,reason='admin action'
    where id=(select max(id) from username_audit where action='rename' and user_id=uid);
end $$;
create function username_admin_settings(actor text, hold_value integer, cooldown_value integer) returns void language plpgsql as $$
begin
  if (hold_value is not null and hold_value not in (30,90,365)) or cooldown_value is null or cooldown_value not between 0 and 90 then raise exception 'invalid_settings' using errcode='23514'; end if;
  update username_settings set hold_days=hold_value,cooldown_days=cooldown_value where id='default';
  insert into username_audit(action,actor_id,reason) values ('settings',actor, 'hold='||coalesce(hold_value::text,'forever')||', cooldown='||cooldown_value::text);
end $$;
create function username_admin_reserve(actor text, raw text, adding boolean) returns void language plpgsql as $$
declare n text := lower(raw); k text := username_key(lower(raw));
begin
  perform 1 from username_settings where id='default' for update;
  if not username_valid(n) then raise exception 'username_invalid' using errcode='23514'; end if;
  if adding then
    if exists(select 1 from username_namespace where key=k and kind in ('profile','house')) then raise exception 'username_taken' using errcode='23505'; end if;
    insert into username_reserved(name,key,locked) values(n,k,false);
    insert into username_audit(action,old_handle,actor_id) values ('block',n,actor);
  else
    delete from username_reserved where key=k and locked=false;
    if not found then raise exception 'username_locked_or_missing' using errcode='23514'; end if;
    insert into username_audit(action,old_handle,actor_id) values ('unblock',n,actor);
  end if;
end $$;
create function username_admin_release(actor text, raw text) returns void language plpgsql as $$
declare n text := lower(raw); r username_redirects%rowtype;
begin
  perform 1 from username_settings where id='default' for update;
  delete from username_redirects where old_handle=n and (expires_at is null or expires_at > now()) returning * into r;
  if not found then raise exception 'username_not_found' using errcode='23514'; end if;
  delete from username_namespace where key=username_key(n) and kind='hold' and handle=n;
  insert into username_audit(action,old_handle,user_id,actor_id,expires_at) values ('release',n,r.user_id,actor,r.expires_at);
end $$;
