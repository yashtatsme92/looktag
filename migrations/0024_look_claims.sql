-- Pre-built creator looks with a self-serve claim (owner decision 2026-12-11).
-- An admin builds an unpublished look under the 'claim-placeholder' owner and
-- sends the creator a private /preview/<token> link. Only the SHA-256 of the
-- token is stored. Claiming moves the look to the creator's account and keeps
-- it unpublished until they publish it themselves.

alter table looks add column if not exists credit_text text;

create table if not exists look_claims (
  id text primary key,
  look_id text not null,
  token_hash text not null unique,
  target_email text not null,
  target_handle text not null default '',
  source_url text not null default '',
  credit_text text not null default '',
  consent_note text not null default '',
  expires_at timestamptz not null,
  used_at timestamptz,
  used_by text,
  revoked_at timestamptz,
  otp_hash text,
  otp_user_id text,
  otp_expires_at timestamptz,
  otp_attempts integer not null default 0,
  otp_sent_count integer not null default 0,
  otp_last_sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists look_claims_look_id_idx on look_claims (look_id);

-- Audit trail: create, claim, revoke, reissue, otp_sent, otp_failed, cleanup.
-- Never stores a token or a code.
create table if not exists look_claim_events (
  id bigserial primary key,
  claim_id text not null,
  event text not null,
  actor text,
  detail text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists look_claim_events_claim_id_idx on look_claim_events (claim_id);

-- One atomic claim. Returns a status word instead of raising, so a wrong code
-- still counts against the attempt limit. p_skip_code is only true when the
-- service has already matched a provider-verified Google/Apple email.
-- 5 = CLAIM_CODE_MAX_ATTEMPTS in src/lib/claims/model.ts.
create or replace function look_claim_complete(
  p_hash text, p_user text, p_creator text, p_code_hash text, p_skip_code boolean
) returns text language plpgsql as $$
declare
  c look_claims%rowtype;
  n integer;
begin
  select * into c from look_claims where token_hash = p_hash for update;
  if not found then return 'unknown'; end if;
  if c.revoked_at is not null then return 'revoked'; end if;
  if c.used_at is not null then return 'used'; end if;
  if c.expires_at <= now() then return 'expired'; end if;
  if not coalesce(p_skip_code, false) then
    if c.otp_attempts >= 5 then return 'code_locked'; end if;
    if c.otp_hash is null or c.otp_user_id is distinct from p_user
       or c.otp_expires_at is null or c.otp_expires_at <= now() then
      return 'code_expired';
    end if;
    if p_code_hash is null or c.otp_hash <> p_code_hash then
      update look_claims set otp_attempts = otp_attempts + 1 where id = c.id;
      insert into look_claim_events (claim_id, event, actor) values (c.id, 'otp_failed', p_user);
      if c.otp_attempts + 1 >= 5 then return 'code_locked'; end if;
      return 'code_wrong';
    end if;
  end if;
  update looks
    set user_id = p_user, creator_name = p_creator, credit_text = nullif(c.credit_text, ''), published = false
    where id = c.look_id and user_id = 'claim-placeholder';
  get diagnostics n = row_count;
  if n = 0 then return 'look_gone'; end if;
  update look_claims set used_at = now(), used_by = p_user, otp_hash = null where id = c.id;
  insert into look_claim_events (claim_id, event, actor, detail)
    values (c.id, 'claim', p_user, case when coalesce(p_skip_code, false) then 'verified_email' else 'code' end);
  return 'ok';
end $$;
