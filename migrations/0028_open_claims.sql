-- Open claims (owner decision 2026-12-16): a pre-built look may be created
-- without a target email. Whoever opens the private link first enters their
-- own email, verifies a 6-digit code sent there (or is already signed in with
-- a provider-verified Google/Apple email) and claims the look. Email-bound
-- claims are unchanged: target_email set, same function behaviour.

alter table look_claims alter column target_email drop not null;
-- Address the pending code was sent to (open claims only).
alter table look_claims add column if not exists otp_email text;
-- Verified address the open claim was claimed with (open claims only).
alter table look_claims add column if not exists claimed_email text;

-- Per-email code limits count otp_sent / otp_failed events whose detail is
-- 'email:' || sha256(lower(email)). Never stores the address itself.
create index if not exists look_claim_events_email_idx
  on look_claim_events (detail, event, created_at) where detail like 'email:%';

drop function if exists look_claim_complete(text, text, text, text, boolean);

-- Same as 0024 for email-bound claims. Open claims (target_email is null):
-- the code path requires the pending otp_email, and the skip path requires the
-- service-verified account email in p_email. Either becomes claimed_email.
-- 5 = CLAIM_CODE_MAX_ATTEMPTS in src/lib/claims/model.ts.
create or replace function look_claim_complete(
  p_hash text, p_user text, p_creator text, p_code_hash text, p_skip_code boolean, p_email text default null
) returns text language plpgsql as $$
declare
  c look_claims%rowtype;
  n integer;
  open_claim boolean;
  claimed text;
begin
  select * into c from look_claims where token_hash = p_hash for update;
  if not found then return 'unknown'; end if;
  if c.revoked_at is not null then return 'revoked'; end if;
  if c.used_at is not null then return 'used'; end if;
  if c.expires_at <= now() then return 'expired'; end if;
  open_claim := c.target_email is null;
  if not coalesce(p_skip_code, false) then
    if c.otp_attempts >= 5 then return 'code_locked'; end if;
    if c.otp_hash is null or c.otp_user_id is distinct from p_user
       or c.otp_expires_at is null or c.otp_expires_at <= now()
       or (open_claim and c.otp_email is null) then
      return 'code_expired';
    end if;
    if p_code_hash is null or c.otp_hash <> p_code_hash then
      update look_claims set otp_attempts = otp_attempts + 1 where id = c.id;
      insert into look_claim_events (claim_id, event, actor, detail)
        values (c.id, 'otp_failed', p_user,
          case when open_claim then 'email:' || encode(sha256(convert_to(lower(trim(c.otp_email)), 'UTF8')), 'hex') else '' end);
      if c.otp_attempts + 1 >= 5 then return 'code_locked'; end if;
      return 'code_wrong';
    end if;
    claimed := c.otp_email;
  else
    claimed := nullif(lower(trim(coalesce(p_email, ''))), '');
    if open_claim and claimed is null then return 'code_expired'; end if;
  end if;
  update looks
    set user_id = p_user, creator_name = p_creator, credit_text = nullif(c.credit_text, ''), published = false
    where id = c.look_id and user_id = 'claim-placeholder';
  get diagnostics n = row_count;
  if n = 0 then return 'look_gone'; end if;
  update look_claims set used_at = now(), used_by = p_user, otp_hash = null,
    claimed_email = case when open_claim then lower(trim(claimed)) else claimed_email end
    where id = c.id;
  insert into look_claim_events (claim_id, event, actor, detail)
    values (c.id, 'claim', p_user, case when coalesce(p_skip_code, false) then 'verified_email' else 'code' end);
  return 'ok';
end $$;
