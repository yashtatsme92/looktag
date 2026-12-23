-- Optional fit / sizing note on each pinned piece.
-- Pieces live in looks.tags_json. Each pin may carry fitNote: trimmed text,
-- at most 120 characters. Blank notes are stored as omitted (read as null).
-- Existing rows are left unchanged; a missing note stays null.
comment on column looks.tags_json is
  'JSON array of pinned pieces. Optional pin fitNote is a short fit or sizing note, max 120 characters.';
