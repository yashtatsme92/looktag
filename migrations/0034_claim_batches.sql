-- One private profile link for 2–5 pre-built looks of the same creator.
-- Only the SHA-256 of the batch token is stored. Individual /preview/<token>
-- links keep working until that look is claimed.

create table if not exists look_claim_batches (
  id text primary key,
  token_hash text not null unique,
  target_handle text not null,
  target_email text,
  expires_at timestamptz not null,
  used_at timestamptz,
  used_by text,
  revoked_at timestamptz,
  otp_hash text,
  otp_user_id text,
  otp_email text,
  otp_expires_at timestamptz,
  otp_attempts integer not null default 0,
  otp_sent_count integer not null default 0,
  otp_last_sent_at timestamptz,
  created_at timestamptz not null default now()
);

alter table look_claims add column if not exists batch_id text;
create index if not exists look_claims_batch_id_idx on look_claims (batch_id);
create index if not exists look_claims_target_handle_idx on look_claims (target_handle);

-- One verification claims every still-open look in the batch. Returns a status
-- word, same family as look_claim_complete. 5 = CLAIM_CODE_MAX_ATTEMPTS.
create or replace function look_claim_batch_complete(
  p_hash text, p_user text, p_creator text, p_code_hash text, p_skip_code boolean, p_email text default null
) returns text language plpgsql as $$
declare
  b look_claim_batches%rowtype;
  c look_claims%rowtype;
  n integer;
  moved integer := 0;
  open_batch boolean;
  claimed text;
begin
  select * into b from look_claim_batches where token_hash = p_hash for update;
  if not found then return 'unknown'; end if;
  if b.revoked_at is not null then return 'revoked'; end if;
  if b.used_at is not null then return 'used'; end if;
  if b.expires_at <= now() then return 'expired'; end if;
  open_batch := b.target_email is null;
  if not coalesce(p_skip_code, false) then
    if b.otp_attempts >= 5 then return 'code_locked'; end if;
    if b.otp_hash is null or b.otp_user_id is distinct from p_user
       or b.otp_expires_at is null or b.otp_expires_at <= now()
       or (open_batch and b.otp_email is null) then
      return 'code_expired';
    end if;
    if p_code_hash is null or b.otp_hash <> p_code_hash then
      update look_claim_batches set otp_attempts = otp_attempts + 1 where id = b.id;
      insert into look_claim_events (claim_id, event, actor, detail)
        values (b.id, 'otp_failed', p_user,
          case when open_batch then 'email:' || encode(sha256(convert_to(lower(trim(b.otp_email)), 'UTF8')), 'hex') else '' end);
      if b.otp_attempts + 1 >= 5 then return 'code_locked'; end if;
      return 'code_wrong';
    end if;
    claimed := b.otp_email;
  else
    claimed := nullif(lower(trim(coalesce(p_email, ''))), '');
    if open_batch and claimed is null then return 'code_expired'; end if;
  end if;

  for c in
    select * from look_claims
    where batch_id = b.id and used_at is null and revoked_at is null and expires_at > now()
    for update
  loop
    update looks
      set user_id = p_user, creator_name = p_creator, credit_text = nullif(c.credit_text, ''), published = false
      where id = c.look_id and user_id = 'claim-placeholder';
    get diagnostics n = row_count;
    if n = 1 then
      update look_claims set used_at = now(), used_by = p_user, otp_hash = null,
        claimed_email = case when c.target_email is null then lower(trim(coalesce(claimed, ''))) else claimed_email end
        where id = c.id;
      insert into look_claim_events (claim_id, event, actor, detail)
        values (c.id, 'claim', p_user, case when coalesce(p_skip_code, false) then 'verified_email' else 'code' end);
      moved := moved + 1;
    end if;
  end loop;

  if moved = 0 then return 'look_gone'; end if;
  update look_claim_batches set used_at = now(), used_by = p_user, otp_hash = null where id = b.id;
  insert into look_claim_events (claim_id, event, actor, detail)
    values (b.id, 'batch_claim', p_user, case when coalesce(p_skip_code, false) then 'verified_email' else 'code' end);
  return 'ok';
end $$;
