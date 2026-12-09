-- Username is required at sign-up (owner decision 2026-12-07).
-- Email sign-ups reserve their name before the user row exists and turn the
-- reservation into the profile once the account commits. Brand-new OAuth and
-- native accounts are marked here until they pick a username. Accounts that
-- existed before this migration are never marked.
create table if not exists username_onboarding (
  user_id text primary key,
  created_at timestamptz not null default now()
);

-- Short reservation for an email sign-up, keyed by the sign-up email. It is a
-- normal 'hold' row, so every availability check already treats it as taken
-- and frees it once it expires (a failed sign-up leaves no user behind, only
-- this reservation, which the same email can retake or which lapses).
create or replace function username_reserve_signup(raw text, email text) returns text language plpgsql as $$
declare
  n text := regexp_replace(lower(trim(coalesce(raw, ''))), '^@', '');
  k text;
  owner text := 'signup:' || lower(trim(coalesce(email, '')));
  held username_namespace%rowtype;
begin
  perform 1 from username_settings where id='default' for update;
  if n = '' then raise exception 'username_required' using errcode='23514'; end if;
  if not coalesce(username_valid(n), false) or exists(select 1 from username_reserved where key=username_key(n)) then
    raise exception 'username_invalid' using errcode='23514';
  end if;
  k := username_key(n);
  select * into held from username_namespace where key=k;
  if found then
    if held.kind='hold' and (held.owner_id=owner or (held.expires_at is not null and held.expires_at <= now())) then
      delete from username_namespace where key=k;
      delete from username_redirects where username_key(old_handle)=k and expires_at is not null and expires_at <= now();
    else
      raise exception 'username_taken' using errcode='23505';
    end if;
  end if;
  delete from username_namespace where kind='hold' and owner_id=owner;
  insert into username_namespace(key,handle,kind,owner_id,expires_at) values (k, n, 'hold', owner, now() + interval '15 minutes');
  return n;
end $$;

-- Turn the reservation into the account's profile (runs after the user commits).
create or replace function username_claim_signup(uid text, display text, raw text, email text, city_value text) returns text language plpgsql as $$
declare
  n text := regexp_replace(lower(trim(coalesce(raw, ''))), '^@', '');
  owner text := 'signup:' || lower(trim(coalesce(email, '')));
begin
  perform 1 from username_settings where id='default' for update;
  if exists(select 1 from profiles where user_id=uid) then return (select handle from profiles where user_id=uid); end if;
  delete from username_namespace where key=username_key(n) and kind='hold' and owner_id=owner;
  insert into profiles(user_id,display_name,handle,city,bio) values (uid, coalesce(nullif(trim(display), ''), 'Creator'), n, coalesce(city_value, ''), '');
  delete from username_onboarding where user_id=uid;
  return n;
end $$;

-- Same as 0019, except an account still in username onboarding cannot get an
-- auto-assigned default handle: it must choose one.
create or replace function username_save_profile(uid text, display text, preferred text, city_value text, bio_value text) returns void language plpgsql as $$
declare p profiles%rowtype; chosen text;
begin
  perform 1 from username_settings where id='default' for update;
  select * into p from profiles where user_id=uid;
  if not found then
    if nullif(preferred,'') is null and exists(select 1 from username_onboarding where user_id=uid) then
      raise exception 'username_required' using errcode='23514';
    end if;
    chosen := coalesce(nullif(preferred,''), username_default(display));
    insert into profiles(user_id,display_name,handle,city,bio) values(uid,display,chosen,coalesce(city_value,''),coalesce(bio_value,''));
    delete from username_onboarding where user_id=uid;
  else
    update profiles set display_name=display, handle=coalesce(nullif(preferred,''),p.handle),
      city=coalesce(city_value,p.city), bio=coalesce(bio_value,p.bio) where user_id=uid;
  end if;
end $$;

create or replace function username_delete_user() returns trigger language plpgsql as $$
begin
  delete from looks where user_id=old.id;
  delete from profiles where user_id=old.id;
  delete from username_onboarding where user_id=old.id;
  return old;
end $$;
