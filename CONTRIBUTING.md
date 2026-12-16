# Contributing to Looktag

## Local development

```sh
npm install
sh scripts/dev.sh
```

Useful variants:

```sh
sh scripts/dev.sh --check       # status only
sh scripts/dev.sh --background  # start and return
```

Unset `DATABASE_URL` uses embedded PGLite. Set `DATABASE_URL` for Neon or another
Postgres server. Use the pooled host (`-pooler`) and `?sslmode=require`
(certificates are checked; `DATABASE_SSL_NO_VERIFY=1` is the local opt-out).
Production without `DATABASE_URL` exits unless `LOOKTAG_ALLOW_EPHEMERAL_DB=1`.
`scripts/dev.sh` runs migrations first. After the first migrate on an empty
database, run `npm run db:seed` (idempotent, and it fills look crops). Do not
import an old PGLite database; seed is the repo catalog only.

Optional local env: copy `.env.example` to a private `.env` (never commit it) or
export variables in your shell. Deploy hosts should inject secrets directly.

## Checks

Every pull request to `main` must bump the `version` in `package.json` to a
higher semver version. Keep the root version in `package-lock.json` in sync.

```sh
npm test            # unit + script tests
npm run test:e2e    # Playwright journey (app must be running)
npm run typecheck
npm run check:auth
```

Point e2e at a running app:

```sh
sh scripts/dev.sh --background
npm run test:e2e
```

## Visual tests

Install Chromium with `npx playwright install chromium`, then run
`npm run test:visual` for rules and screenshots, or `npm run test:visual:rules`
for rules alone. Use `npm run test:visual:report` to open the HTML report.

Require `neon-preview-branch / visual-rules`; it runs against the PR preview.
`visual / visual-screenshots` runs on the local test app and is informational
through December 29, 2026. Add it as a required check starting December 30, 2026.

Record screenshot baselines on the CI runner: manually run the visual workflow
with `update_baselines: true`, download the `visual-baselines` artifact into
`e2e/visual/__screenshots__/`, review and commit the images. Verify two normal
runs are green. For local iteration, `npm run test:visual:update` updates snapshots.

Pins keep their 28px visible circles with an invisible 44px `::after` hit target;
the rule suite measures that hit target rather than exempting pins from the
minimum control-size rule.

When a known issue is fixed, the rules suite reports an unexpected pass. Remove
or narrow the matching entry in `e2e/visual/known-issues.ts`, rerun the rules, and
update the screenshots. Add known issues only for accepted deviations with a ticket.

## Admin bootstrap for local / e2e

Admin is **not** seeded with a default password. For Studio / admin e2e flows:

```sh
export ADMIN_BOOTSTRAP_PASSWORD='choose-a-local-secret'
# optional override (defaults to hello@thelooktag.com)
export ADMIN_EMAIL='hello@thelooktag.com'
# required when NODE_ENV=production
# export ADMIN_BOOTSTRAP=1
sh scripts/dev.sh --background
npm run test:e2e
```

`tests/e2e/helpers.mjs` reads `ADMIN_BOOTSTRAP_PASSWORD` / `ADMIN_EMAIL` — it
does not embed a password. After first bootstrap, unset the bootstrap vars and
change the admin password (Better Auth email/password `changePassword`).

## Production hardening

See the production checklist in `README.md` (auth secrets, admin bootstrap,
preview OAuth fallback, rotation of legacy `admin@looktag.studio` credentials).
