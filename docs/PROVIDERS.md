# Providers

Each vendor sits behind `src/lib/providers/<capability>/`. The app calls the resolver in `index.ts`. Swap a vendor by changing the env var, not the call sites. Contract tests run the local adapter and do not hit the network.

An unknown `*_PROVIDER` value throws at resolve time. The error names the variable and the allowed values (`Unknown DB_PROVIDER "postgress". Expected postgres|pglite|neon.`). There is no silent fallback. An unset variable still uses the default below.

`bootProviders()` checks every provider variable before the process listens: `DB_PROVIDER`, `AI_PROVIDER`, `ERROR_PROVIDER`, `SHOP_SEARCH_PROVIDER`, `STORAGE_PROVIDER`, `TELEMETRY_PROVIDER`, `EMAIL_PROVIDER`, `AUTH_PROVIDER`, and `SUGGEST_PROVIDER`. A typo exits the process with that error. It does not listen and it does not wait for the first request. Vite calls it from `configureServer`. The production server calls it from `server/plugins/refuse-ephemeral.ts`.

`captureException` and `captureMessage` never throw. If `ERROR_PROVIDER` is invalid or the adapter fails, the failure is logged and the original error is reported with the console adapter.

## db

Interface: `Sql` in `providers/db/types.ts` (tagged template and `.query()`).

Adapters: `postgres.ts` (the only `pg` import) and `pglite.ts` (the only PGLite import). `pglite-dialect.ts` is the Better Auth dialect for the embedded database. `src/lib/db.ts` does not import those modules. `providers/db/index.ts` is the registry: it picks one adapter and re-exports `openEmbeddedDb`, `sharedPgPool`, and `embeddedAuthDatabase`.

Env: `DB_PROVIDER=postgres|pglite`. `neon` is a legacy alias of `postgres`. Unset follows `DATABASE_URL` (`postgres` when it is set, otherwise `pglite`). `DB_PROVIDER=postgres` or `neon` with no `DATABASE_URL` throws `DB_PROVIDER=postgres requires DATABASE_URL.` It does not fall back to PGLite. `DB_PROVIDER=pglite` selects PGLite even when `DATABASE_URL` is set. That URL is ignored, and the process logs `[db] DB_PROVIDER=pglite ignores DATABASE_URL.` Production still refuses in-memory PGLite unless `LOOKTAG_ALLOW_EPHEMERAL_DB=1` (or `ALLOW_EPHEMERAL_DB=1`) is set, whether or not `DATABASE_URL` is set. The error names `DB_PROVIDER=pglite`.

`getSql()` and `dbSource` stay on `src/lib/db.ts` and delegate to the registry.

Neon pooler detection is an optional hint in `providers/db/neon-pooler.ts`. Migrate uses it to pick a transaction lock on a `-pooler` host.

Production on in-memory PGLite exits when the server boots unless `LOOKTAG_ALLOW_EPHEMERAL_DB=1` (or `ALLOW_EPHEMERAL_DB=1`) is set. That includes an unset database and `DB_PROVIDER=pglite` (the URL does not waive the guard). `server/plugins/refuse-ephemeral.ts` imports `providers/db/refuse-ephemeral.ts` so Nitro evaluates that guard before listen, not on the first request. CI production builds set `LOOKTAG_ALLOW_EPHEMERAL_DB=1`.

## storage

Interface: `put(key, body, contentType, { cacheControl })`, `get`, `delete`, `publicUrl`. Look photos go through this interface on upload and in the backfill script. No vendor SDK is imported outside `s3.ts`.

Adapters: `local.ts` (`.data/storage`, served at `/storage` by the Vite dev server and by `server/middleware/local-storage.ts` in production) and `s3.ts` (S3-compatible, including Cloudflare R2 via `S3_ENDPOINT`). The AWS SDK loads only when `s3` or `r2` is selected.

Each published look stores thumb (~200px), card (~600px) and detail (~1200px) derivatives, WebP plus a JPEG fallback. AVIF is written only when `LOOK_IMAGE_AVIF=1`. Keys are `looks/{hash of the look id}/{content hash}/{size}.{ext}` — the look id is not in the URL — with `Cache-Control: public, max-age=31536000, immutable`. The original file is not kept. `image_src` is the detail JPEG. `/api/v1/looks` and `/api/v1/looks/:id` also return `images.thumb`, `images.card` and `images.detail` (WebP) plus `images.jpeg`. Unpublished rows are not uploaded. Deleting a look deletes its objects.

Env: `STORAGE_PROVIDER=local|s3|r2` (default `local`). `S3_ENDPOINT`, `S3_REGION` (`auto` on R2), `S3_BUCKET` (default `looktag-photos`), `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `STORAGE_PUBLIC_BASE_URL` (public origin such as `https://img.thelooktag.com`, no trailing slash). `LOOK_IMAGE_AVIF=1` also writes AVIF.

Backfill (requires `DATABASE_URL`; seed JPEGs are read from `public/looks`):

1. Deploy this release first, so `migrations/0017_look_image_variants.sql` has run, then restart after the storage env vars are set.
2. Dry-run (writes nothing): `node --experimental-strip-types scripts/migrate-look-photos.mjs`
3. Real run: `node --experimental-strip-types scripts/migrate-look-photos.mjs --apply`
4. Copy `.data/look-photo-migration-backup.json` off the machine.
5. `node --experimental-strip-types scripts/migrate-look-photos.mjs --rollback --apply` only if the feed looks wrong. `--rollback` alone lists the rows and keys and writes nothing.

`MIGRATE_LOOK_PHOTOS=1` is a local request hook for measuring the homepage. It does not run when `NODE_ENV=production`, so setting it on Render does nothing. Use the script above.

## errors

Interface: `captureException`, `captureMessage`, `setUser`.

Adapters: `console.ts` (default) and `sentry.ts` (`@sentry/node` on the server, `@sentry/react` in the browser). The Sentry SDK loads only when selected. Use an EU ingest DSN when `SENTRY_REGION=eu`.

Env: `ERROR_PROVIDER=console|sentry|none` (default `console`). `SENTRY_DSN`. `SENTRY_REGION`.

The route error screen and the server catch sites call this reporter.

## telemetry

Set `PIECE_VISITOR_SECRET` to a dedicated, stable, high-entropy secret shared by all production instances to sign the per-piece view-deduplication cookie. Do not reuse `BETTER_AUTH_SECRET`. When it is missing or blank in production, piece-event tracking is disabled and no visitor cookie is issued. Development and tests use a process-local random secret if it is unset. View-deduplication rows older than 30 days are deleted on subsequent piece-event writes.

`@opentelemetry/*` is imported only from `providers/telemetry/otlp.ts`. Callers outside that folder import `@/lib/providers/telemetry` (the index), not the `otlp` adapter. The import scan rejects a direct `providers/telemetry/otlp` import. The OTLP HTTP POST lives in `postOtlp`. `src/lib/observability/store.server.ts` calls `postOtlp`; it does not call `fetch` itself.

Env: `TELEMETRY_PROVIDER=otlp|none` (default `otlp`). Deployment environment is `APP_ENV`, then `VERCEL_ENV`, then `NODE_ENV`.

## ai

Interface: `describeImage()`, `searchProducts()`.

Adapters: `xai.ts`, `gemini.ts`, and `stub.ts`. The stub is deterministic and makes no network call. `process.env.XAI_API_KEY` is read only in `providers/ai/xai.ts` (`readXaiApiKey`). Gemini reads `GEMINI_API_KEY`, then `GOOGLE_API_KEY`, in `providers/ai/gemini.ts`. Suggest calls `readAiApiKey`.

Env: `AI_PROVIDER=xai|gemini|stub`. Unset is `xai` when a key is present, otherwise `stub`. `XAI_API_KEY`. `GEMINI_API_KEY`.

## shop-search

Interface: `search(query, region, domains)` and `searchEngine(engine, ...)`.

Adapters: `brave.ts`, `google-cse.ts`, and `duckduckgo.ts` (the HTML results fetch). Suggest picks Brave, Google, or DuckDuckGo through `searchEngine`. It does not import the adapters.

Env: `SHOP_SEARCH_PROVIDER=brave|google-cse|duckduckgo` (default `brave`). `google` is an alias of `google-cse`. `SUGGEST_PROVIDER` is unset or `shop-search` (shop search is the suggest vendor). Any other value throws at boot. Per-request keys still come from catalog settings.

## auth

`providers/auth/social.ts` returns the Google and Apple credential block. `providers/auth/password.ts` is the only `better-auth/crypto` import (`hashPassword`, `verifyPassword`). App account and bootstrap code call that adapter.

Better Auth stays the framework. `AUTH_PROVIDER` is unset or `better-auth`. Any other value throws at boot. Its other imports are confined to:

- `src/lib/auth/server.ts`
- `src/lib/auth/gate-session.server.ts`
- `src/lib/auth/method-gate.ts`
- `src/lib/auth/client.ts`

Env: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `APPLE_CLIENT_ID`, `APPLE_CLIENT_SECRET`, `APPLE_APP_BUNDLE_IDENTIFIER`.

## email

Interface: `send({ to, subject, html, text, replyTo })`.

Adapters: `console.ts` (default) and `resend.ts`.

Env:

- `EMAIL_PROVIDER=console|resend`. Unset is `console`, including local and tests.
- `RESEND_API_KEY` when `EMAIL_PROVIDER=resend`. Production exits at startup if that key is missing. The key is never logged.
- `EMAIL_FROM`, such as `Looktag <feedback@thelooktag.com>`. Unset uses that address. It must be on a domain verified in Resend.

A Resend HTTP error throws. Feedback stores the row, returns `send_failed`, and the form keeps the text.

## Boundary check

`scripts/check-provider-imports.mjs` rejects vendor imports outside `src/lib/providers/**`. That includes `pg`, PGLite, the AWS SDK, Sentry, OpenTelemetry, `kysely`, `duckduckgo.com`, and `better-auth` / `@better-auth` outside the four auth files above. CI runs it in the unit job, after `tsc` and before the unit tests. `src/lib/providers/**/*.test.ts` is quoted in the `test` script so the shell does not expand the glob.
