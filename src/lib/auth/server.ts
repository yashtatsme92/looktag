/**
 * Self-hosted Better Auth for THIS app (server-only).
 *
 * Pre-wired for live preview + deploy — do not rewrite this file. To enable
 * local email/password, flip the flag in `./email-password` only (see auth skill).
 *
 * The app runs its own Better Auth at `/api/auth/*`, so the session cookie stays
 * on this app's own origin. Sign-in federates to the shared **Grok auth broker**
 * (`GROK_AUTH_ISSUER`) via the `genericOAuth` plugin — the broker brokers the
 * upstream sign-in methods (Google, X, …) and holds their shared secrets; this
 * app only holds its own client id/secret and names the upstream it wants via
 * each provider's `idp` hint.
 *
 * Tri-mode:
 *   - Deployed: the deployer injects a per-app `GROK_AUTH_*` + `BETTER_AUTH_URL`
 *     + `DATABASE_URL`, so real federated auth is persisted in Postgres.
 *   - Sandbox live preview: no injection -> falls back to the shared **preview
 *     client** (`./preview`) and derives the preview's `https://*.grok-sandbox.com`
 *     origin from the request, so real sign-in works (no demo users). Sessions
 *     and identities persist in the embedded PGLite DB (same DB as app data);
 *     the process restart wipes both. Live-preview iframe clients use a bearer
 *     token (partitioned cookies) — see `client.ts`.
 *   - Off (`VITE_AUTH_ENABLED=false`, the shipped default): no providers;
 *     `requireUserId` resolves a dev user with no database configured, and
 *     throws fail-closed once `DATABASE_URL` is set (see `verify.server.ts`).
 *
 * NEVER import this from client code — it pulls in `pg` + the preview secret +
 * server-only Better Auth internals. The client uses `@/lib/auth/client`;
 * components read the user via `@/lib/auth/use-current-user`; server functions get
 * a verified id via `@/lib/auth/middleware`.
 */
import { expo } from "@better-auth/expo";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { bearer, genericOAuth } from "better-auth/plugins";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { getCookie } from "@tanstack/react-start/server";
import { randomBytes } from "node:crypto";
import { authDatabase, ensureDbReady, getSql } from "../db";
import { emailAndPasswordEnabled } from "./email-password";
import { GATE_PROVIDER_ID, gateIdentitySessions } from "./gate-session.server";
import { enforceSignInMethod, methodForAuthRequest } from "./method-gate";
import { nativeTrustedOrigins } from "./native";
import { deployedTrustedOrigins, parseTrustedOrigins } from "./trusted-origins";
import { appleOriginNeeded, socialProvidersForDeploy } from "@/lib/providers/auth/social";
import { GROK_PROVIDERS } from "./providers";
import { isEmailSignupPath, signupUsernameFromBody, usernameDbFailure } from "../usernames/signup";
import { claimSignupUsername, markUsernameOnboarding, reserveSignupUsername } from "../usernames/signup.server";
import { readSettings } from "../settings/store.server";
import {
  GROK_ISSUER_DEFAULT,
  PREVIEW_ALLOWED_HOSTS,
  PREVIEW_CLIENT_ID,
  PREVIEW_CLIENT_SECRET,
  parsePreviewTrustedHosts,
  resolveAuthSecret,
  resolveDeployedBaseURL,
  shouldRegisterGrokBroker,
} from "./preview";

// Kick (and share) PGLite bootstrap as soon as the auth server module loads.
void ensureDbReady();

/**
 * Preview secret must outlive module reloads: PGLite (and its session rows) is
 * stored on `globalThis`, so an HMR re-eval of this file must NOT mint a new
 * signing secret or every existing session becomes invalid mid-dev. Process
 * restart clears both the secret and PGLite together.
 */
const globalAuthRef = globalThis as typeof globalThis & {
  __grokAuthPreviewSecret__?: string;
};
function previewAuthSecret(): string {
  globalAuthRef.__grokAuthPreviewSecret__ ??= randomBytes(32).toString("hex");
  return globalAuthRef.__grokAuthPreviewSecret__;
}

/** Signing secret. Sandbox previews stay process-stable across HMR. APP_ENV=preview must set BETTER_AUTH_SECRET. */
export function authSecret(): string {
  return resolveAuthSecret(process.env, previewAuthSecret);
}

/** Read an env var, treating empty/whitespace as unset. */
const env = (key: string): string | undefined => {
  const value = process.env[key]?.trim();
  return value ? value : undefined;
};

// Explicit off-switch. The deployer sets `VITE_AUTH_ENABLED=true` when it
// provisions auth; set it to "false" to force auth off everywhere (dev user).
const authDisabled = env("VITE_AUTH_ENABLED") === "false";

// Broker federation creds: the deployer injects a per-app client when deployed;
// otherwise fall back to the shared live-preview client, which the broker accepts
// for any `*.grok-sandbox.com` callback (see `./preview`).
const previewDeploy = !shouldRegisterGrokBroker(process.env);
const grokIssuer = env("GROK_AUTH_ISSUER") ?? GROK_ISSUER_DEFAULT;
// Keep the broker client ids even on previews. `authConfigured` must stay true
// so email/password sessions resolve. The broker plugin itself is omitted below.
const grokClientId = env("GROK_AUTH_CLIENT_ID") ?? PREVIEW_CLIENT_ID;
const grokClientSecret = env("GROK_AUTH_CLIENT_SECRET") ?? PREVIEW_CLIENT_SECRET;

/** True when federated sign-in is active (real auth is enforced). */
export const authConfigured = !authDisabled && Boolean(grokClientId && grokClientSecret);

// This app's own Better Auth origin. When deployed the deployer injects the
// public URL. In the sandbox live preview there's no fixed URL (each preview gets
// a dynamic `*.grok-sandbox.com` host), so we hand Better Auth a dynamic baseURL:
// it derives the origin per-request from the (proxied) host, validated against the
// preview allowlist, which makes the OAuth `redirect_uri` the concrete preview URL
// the broker's preview client accepts.
const explicitBaseURL = resolveDeployedBaseURL(process.env);
// Explicit `string[]` (not a readonly tuple) — Better Auth's DynamicBaseURLConfig
// requires a mutable `allowedHosts: string[]`.
const previewAllowedHosts: string[] = [...PREVIEW_ALLOWED_HOSTS];
// Local `npm run dev` (port 8080 contract). Browsers may send Origin as any of
// these for the same server — trusting only `localhost` rejects `127.0.0.1` and
// breaks email/password with "Invalid origin".
const LOCAL_DEV_ORIGINS: string[] = [
  "http://localhost:8080",
  "http://127.0.0.1:8080",
  "http://[::1]:8080",
];
const baseURL = explicitBaseURL ?? {
  // Include loopback hosts so dynamic baseURL resolves for local email/password
  // (not only the preview wildcard).
  allowedHosts: [...previewAllowedHosts, "localhost", "127.0.0.1", "[::1]"],
  // `auto` → trust both http:// and https:// expansions of allowedHosts
  // (preview is https; local dev is http).
  protocol: "auto" as const,
  fallback: "http://localhost:8080",
};

// Origins Better Auth accepts on credentialed POSTs (sign-up/sign-in, etc.).
// Missing entries here surface as FORBIDDEN "Invalid origin".
// Explicit deploys add APP_URL and TRUSTED_ORIGINS (e.g. the old host during a
// domain move). An invalid TRUSTED_ORIGINS entry fails boot (names only).
const trustedOrigins: string[] = explicitBaseURL
  ? deployedTrustedOrigins(process.env, explicitBaseURL, LOCAL_DEV_ORIGINS)
  : [
      ...parseTrustedOrigins(process.env.TRUSTED_ORIGINS),
      // Host wildcards (matched against Origin's host)
      ...previewAllowedHosts,
      // Full-origin wildcards (matched against Origin)
      ...previewAllowedHosts.flatMap((host) => [`https://${host}`, `http://${host}`]),
      ...LOCAL_DEV_ORIGINS,
    ];

// Native app (Expo) deep-link origins for OAuth callbacks.
trustedOrigins.push(...nativeTrustedOrigins);

for (const host of parsePreviewTrustedHosts(process.env.PREVIEW_TRUSTED_HOSTS)) {
  trustedOrigins.push(host);
  if (!host.includes("://")) trustedOrigins.push(`https://${host}`);
}

// Direct Google / Apple sign-in for the native app, enabled only when their
// credentials are configured (the web app keeps using the broker providers).
// Previews (APP_ENV=preview) are email/password only.
if (!previewDeploy && appleOriginNeeded()) {
  trustedOrigins.push("https://appleid.apple.com");
}
const socialProviders = socialProvidersForDeploy(process.env);

// Static broker OAuth endpoints (skip OIDC discovery on every sign-in / callback).
// Discovery would cost an extra network hop to the broker before the popup can
// even redirect to Google/X — the live-preview popup felt stuck on the app for
// that whole round-trip. These paths match the broker's discovery document.
const issuerBase = grokIssuer.replace(/\/+$/, "");
const grokAuthorizationUrl = `${issuerBase}/api/auth/oauth2/authorize`;
const grokTokenUrl = `${issuerBase}/api/auth/oauth2/token`;
const grokUserInfoUrl = `${issuerBase}/api/auth/oauth2/userinfo`;

// Postgres when DATABASE_URL is set, otherwise the embedded PGLite dialect.
// The choice lives in db.ts (`authDatabase`) so this file stays vendor-free.
// Both use the Better Auth schema from migrations/auth/0001_auth.sql, copied
// into migrations/ when the app turns sign-in on.
const database = authDatabase();

/** Session token cookie name — also read by the live-preview popup completion page. */
export const SESSION_TOKEN_COOKIE = "__Host-grok-auth.session_token";

// Built separately so the `betterAuth({...})` call stays easy to edit without
// breaking brackets (models often trip on the conditional plugin spread).
const grokOAuthPlugin =
  authConfigured && !previewDeploy
    ? genericOAuth({
        config: GROK_PROVIDERS.map(({ providerId, idp }) => ({
          providerId,
          clientId: grokClientId as string,
          clientSecret: grokClientSecret as string,
          // Prefer static endpoints over `discoveryUrl` so initiating (and
          // completing) OAuth does not wait on a broker discovery fetch.
          authorizationUrl: grokAuthorizationUrl,
          tokenUrl: grokTokenUrl,
          userInfoUrl: grokUserInfoUrl,
          scopes: ["openid", "profile", "email"],
          // `prompt: "login"` forces the broker to re-authenticate against the
          // upstream on every sign-in instead of silently reusing an existing
          // broker session. Combined with the broker sending Google
          // `prompt=select_account`, the user always gets the account chooser
          // and can pick (or switch) which account to sign in with.
          authorizationUrlParams: { idp, prompt: "login" },
        })),
      })
    : null;

export const auth = betterAuth({
  baseURL,
  // Sandbox: process-stable secret so HMR doesn't drop PGLite sessions.
  // APP_ENV=preview throws here when BETTER_AUTH_SECRET is missing — a random
  // per-instance secret would invalidate sessions across Netlify functions.
  secret: authSecret(),
  database,

  // CSRF / origin check for credentialed auth POSTs (email sign-up/sign-in, …).
  // See `trustedOrigins` construction above — must cover live preview hosts AND
  // local loopback variants, or clients get "Invalid origin".
  trustedOrigins,

  socialProviders,

  // Username is required at sign-up (owner decision 2026-12-07).
  // - Email: the sign-up body must carry a valid, free `username`. It is
  //   reserved atomically before the user row is written (one winner under
  //   concurrency) and becomes the profile once the account commits.
  // - Every other new account (Google, Apple, X, native, gate): no handle is
  //   auto-assigned. It is marked for the one-time pick-a-username step.
  // No profile is created on session start, so existing accounts are untouched.
  databaseHooks: {
    user: {
      create: {
        before: async (user, ctx) => {
          if (!isEmailSignupPath(ctx?.path)) return;
          const username = signupUsernameFromBody(ctx?.body);
          if (!username.ok) throw new APIError("BAD_REQUEST", { message: username.message, code: username.code });
          try {
            await reserveSignupUsername(await getSql(), username.value, user.email);
          } catch (error) {
            const failure = usernameDbFailure(error);
            if (failure) throw new APIError(failure.code === "USERNAME_TAKEN" ? "CONFLICT" : "BAD_REQUEST", failure);
            throw error;
          }
        },
        after: async (user, ctx) => {
          const sql = await getSql();
          if (!isEmailSignupPath(ctx?.path)) {
            await markUsernameOnboarding(sql, user.id);
            return;
          }
          const username = signupUsernameFromBody(ctx?.body);
          const body = (ctx?.body ?? {}) as Record<string, unknown>;
          try {
            if (!username.ok) throw new Error("username_required");
            await claimSignupUsername(sql, {
              userId: user.id,
              displayName: user.name,
              username: username.value,
              email: user.email,
              city: typeof body.city === "string" ? body.city.trim().slice(0, 80) : null,
            });
          } catch (error) {
            // Never leave an account without its chosen username: undo it.
            await sql`delete from "user" where id = ${user.id}`.catch(() => {});
            const failure = usernameDbFailure(error);
            if (failure) throw new APIError(failure.code === "USERNAME_TAKEN" ? "CONFLICT" : "BAD_REQUEST", failure);
            throw error;
          }
        },
      },
    },
  },

  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (methodForAuthRequest(ctx.path, ctx.body)) {
        const requestContext = ctx as typeof ctx & {
          params?: Record<string, unknown>;
          request?: Request;
        };
        enforceSignInMethod(ctx.path, ctx.body, await readSettings(), {
          params: requestContext.params,
          requestUrl: requestContext.request?.url,
        });
      }
      // Cheap early reject before any password hashing; the atomic claim is in databaseHooks.
      if (isEmailSignupPath(ctx.path)) {
        const username = signupUsernameFromBody(ctx.body);
        if (!username.ok) throw new APIError("BAD_REQUEST", { message: username.message, code: username.code });
      }
    }),
  },

  // Encrypt broker-issued OAuth tokens at rest, and treat the broker's upstreams
  // as trusted first-party identities. The broker owns identity and X emails are
  // synthetic/unverified, so WITHOUT this a login can fail with
  // `account_not_linked` (Better Auth refuses to attach an untrusted, unverified
  // identity to an existing user). Google and X carry DISTINCT emails, so this
  // never merges them into one user — they stay separate identities.
  account: {
    encryptOAuthTokens: true,
    accountLinking: {
      enabled: true,
      trustedProviders: [...GROK_PROVIDERS.map((p) => p.providerId), GATE_PROVIDER_ID],
      // X's synthetic email is never "verified", so don't gate linking on the
      // local user's email-verified state.
      requireLocalEmailVerified: false,
    },
  },

  // Cache the session in the short-lived signed `session_data` cookie so reads
  // (incl. the client's `/get-session`) skip the DB — this shrinks the "loading"
  // window and reduces auth flicker. See the `auth` skill for the full
  // flicker-prevention guidance (gate on `isPending`; SSR the session).
  session: { cookieCache: { enabled: true, maxAge: 300 } },

  // Local email/password — toggled only via `./email-password` (not a plugin).
  ...(emailAndPasswordEnabled ? { emailAndPassword: { enabled: true } } : {}),

  // `__Host-` prefixed cookies: the browser REFUSES any same-named cookie that
  // carries a `Domain` attribute, so a sibling `*.grok.me` app cannot "toss" a
  // `Domain=.grok.me` session cookie onto this app. `__Host-` requires Secure +
  // Path=/ + no Domain; Better Auth otherwise uses `__Secure-` (which permits
  // Domain), so we drop its auto prefix (`useSecureCookies: false`) and set
  // Secure + the names ourselves. (Browsers allow Secure cookies on
  // `http://localhost`, so local dev still works.)
  advanced: {
    useSecureCookies: false,
    defaultCookieAttributes: { secure: true, sameSite: "lax", path: "/" },
    cookies: {
      session_token: { name: SESSION_TOKEN_COOKIE },
      session_data: { name: "__Host-grok-auth.session_data" },
      account_data: { name: "__Host-grok-auth.account_data" },
      dont_remember: { name: "__Host-grok-auth.dont_remember" },
    },
  },

  plugins: [
    gateIdentitySessions(),

    // One genericOAuth provider per upstream (when auth is on), all federating
    // to the broker with the SAME client and differing only by the `idp` hint.
    ...(grokOAuthPlugin ? [grokOAuthPlugin] : []),

    // Accept `Authorization: Bearer <session-token>` as an alternative to the
    // cookie. Needed for the LIVE PREVIEW: the app runs in an embedded iframe
    // where cookies are partitioned, so after popup sign-in it authenticates with
    // a bearer token instead (see `client.ts` / the `auth` skill). The hook only
    // fires when an Authorization header is present, so the cookie path
    // (deployed apps) is unaffected.
    bearer(),

    // Native app (Expo) support: Origin override + deep-link cookie hand-off.
    // After `bearer()`; `tanstackStartCookies()` stays last.
    expo(),

    // Bridges Better Auth's Set-Cookie into TanStack Start responses. MUST be
    // last so it runs after every other plugin's hooks.
    tanstackStartCookies(),
  ],
});

export function readSessionToken(): string | null {
  return getCookie(SESSION_TOKEN_COOKIE) ?? null;
}

// Re-exported for convenience; the array lives in the dependency-free
// `providers.ts` so the client can import it too.
export { GROK_PROVIDERS } from "./providers";
