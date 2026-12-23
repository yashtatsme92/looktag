# Echo

Echo is a dedicated page at `/echo/$lookId`. Home and Look detail open it from the Echo hangtag. Ranking runs on the server.

## Route

- `/echo/<id>` server-renders. An unknown or unpublished id is a 404.
- Legacy `/#echo:<id>` and `/looks/<id>?echo=1` replace to `/echo/<id>`. Bare `#echo` returns to `/`.
- Back uses in-app history when it exists, otherwise `/looks/<id>`.
- There are no chips, trail, sort, or `tone` param.

## Ranking (`echo-v1`)

`getEchoLooks` scores published looks with an image against the source:

1. Same piece (normalized shop URL or Style id): 40 each, max 80.
2. Same brand and garment category: 15 each, max 30. Same brand only: 5, max 10.
3. Same House (collection label or pin Style): 20.
4. Moods: 20 × Jaccard.
5. Same creator: 4, tie-break only. A creator-only look never qualifies.

Keep a candidate when score ≥ 12 and it has at least one non-creator signal. Order is score, then `created_at` desc, then id. At most 3 looks per creator in the top 12. Never pad with For you.

Each match has a `why` line. Sparse is 1–3 matches. Empty is 0.

## Page

The header keeps a small 3:4 thumbnail of the source look. Tiles show Save only. No prices.

`GET /api/v1/looks/$id/echo` returns `{ source, matches, isSparse, isEmpty, version }`.
