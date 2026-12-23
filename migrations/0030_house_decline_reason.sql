-- Admin decline stores a reason the applicant can act on.
-- Safe to re-run: column and unique owner index are added only when missing.

alter table fashion_labels
  add column if not exists decline_reason text not null default '';

-- One application row per owner. Duplicate applies reuse the existing house.
create unique index if not exists fashion_labels_owner_user_id_uidx
  on fashion_labels (owner_user_id)
  where owner_user_id is not null and owner_user_id <> '';
