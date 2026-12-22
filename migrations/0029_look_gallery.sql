-- Extra look photos (slides 2–6). Null or [] means a single cover photo.
-- The cover stays in image_src / image_variants_json / crop_json.
alter table looks add column if not exists gallery_json text;
