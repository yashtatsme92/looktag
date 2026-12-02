import { execSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";
import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { nitro } from "nitro/vite";
// @ts-expect-error JS plugin alongside the TS vite config
import { grokPwaPlugin } from "./scripts/grok-pwa-plugin.mjs";
// @ts-expect-error JS module alongside the TS vite config
import { copyPgliteAssets } from "./scripts/copy-pglite-assets.mjs";
// @ts-expect-error JS plugin alongside the TS vite config
import { appEnvPlugin } from "./scripts/app-env-plugin.mjs";
import { isMigrationFile } from "./scripts/migration-plan.mjs";
import { resolveNitroPreset, shouldCopyPgliteAssets } from "./scripts/nitro-preset.mjs";
import { rewriteBakedPreviewEnvModule } from "./src/lib/auth/preview.ts";
import {
  readPackageVersion,
  resolveBuildCommit,
  shortCommit,
} from "./src/lib/build-commit.ts";
import { proxyIngest } from "./src/lib/analytics/ingest-proxy.ts";

/** Dev server for `/storage/*` (Nitro middleware covers production). */
function localStorageDevPlugin(): Plugin {
  return {
    name: "looktag-local-storage",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = req.url?.split("?")[0] ?? "";
        if (!url.startsWith("/storage/")) return next();
        try {
          const { storageFileResponse } = await import("./src/lib/looks/storage-http.ts");
          const response = await storageFileResponse(url);
          if (!response) return next();
          res.statusCode = response.status;
          response.headers.forEach((value, key) => res.setHeader(key, value));
          if ((req.method ?? "GET").toUpperCase() === "HEAD") {
            res.end();
            return;
          }
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (error) {
          next(error);
        }
      });
    },
  };
}

/** Dev twin of server/middleware/ingest.ts. Production uses Nitro. */
function ingestDevPlugin(): Plugin {
  return {
    name: "looktag-ingest-proxy",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const raw = req.url ?? "";
        const path = raw.split("?")[0] ?? "";
        if (path !== "/ingest" && !path.startsWith("/ingest/")) return next();
        try {
          const host = req.headers.host ?? "127.0.0.1";
          const chunks: Buffer[] = [];
          for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
          const method = (req.method ?? "GET").toUpperCase();
          const headers = new Headers();
          const contentType = req.headers["content-type"];
          if (typeof contentType === "string") headers.set("content-type", contentType);
          const encoding = req.headers["content-encoding"];
          if (typeof encoding === "string") headers.set("content-encoding", encoding);
          const bodyless = method === "GET" || method === "HEAD";
          const request = new Request(`http://${host}${raw}`, {
            method,
            headers,
            body: bodyless ? undefined : Buffer.concat(chunks),
          });
          const response = await proxyIngest(request);
          if (!response) return next();
          res.statusCode = response.status;
          response.headers.forEach((value, key) => res.setHeader(key, value));
          if (method === "HEAD") {
            res.end();
            return;
          }
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (error) {
          next(error);
        }
      });
    },
  };
}

/** The files `src/lib/db.ts` globs — same directory, same non-recursive scope. */
function hasGlobbedMigrations(root: string): boolean {
  try {
    return readdirSync(join(root, "migrations")).some(isMigrationFile);
  } catch {
    return false;
  }
}

/**
 * Production only. Dev (`apply: "serve"`) never runs this, so the preview
 * server keeps loading PGLite from node_modules.
 *
 * `closeBundle` fires once per Vite environment. Copy only when the Nitro
 * server environment closes, after `.output/server` is on disk.
 */
function pgliteAssetsPlugin(): Plugin {
  return {
    name: "app-builder:pglite-assets",
    apply: "build",
    closeBundle() {
      if (this.environment.name !== "nitro") return;
      if (!shouldCopyPgliteAssets()) {
        console.log(`[pglite] skip asset copy for preset ${resolveNitroPreset()}`);
        return;
      }
      const code = copyPgliteAssets();
      if (code !== 0) this.error("[pglite] production build is missing wasm/data assets");
    },
  };
}

function getBuildInfo() {
  const packageJson = JSON.parse(
    readFileSync(new URL("./package.json", import.meta.url), "utf8"),
  ) as {
    version?: unknown;
  };
  const version = readPackageVersion(packageJson);
  let gitHead = "";
  try {
    gitHead = execSync("git rev-parse HEAD", {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    // Docker and source archives may not include .git.
  }
  const commit = shortCommit(resolveBuildCommit(process.env, gitHead));
  return {
    version,
    commit,
    builtAt: new Date().toISOString(),
  };
}

const buildInfo = getBuildInfo();

/**
 * Inline preview env into the server bundle only. Netlify functions never see
 * build-time NETLIFY / CONTEXT / DEPLOY_PRIME_URL or netlify.toml variables.
 * The client environment is skipped so secrets stay out of `dist`.
 */
function bakePreviewEnvPlugin(): Plugin {
  return {
    name: "looktag:bake-preview-env",
    apply: "build",
    enforce: "pre",
    applyToEnvironment(environment) {
      return environment.name !== "client" && environment.config.consumer !== "client";
    },
    transform(code, id) {
      const path = id.split("?")[0]?.replaceAll("\\", "/");
      if (!path?.endsWith("/src/lib/baked-preview-env.ts")) return null;
      const name = this.environment?.name;
      if (!name || name === "client" || this.environment?.config.consumer === "client") {
        return null;
      }
      return rewriteBakedPreviewEnvModule(code, name, process.env);
    },
  };
}

/**
 * Finish PGLite bootstrap during dev-server setup (before traffic). Vite awaits
 * async `configureServer` hooks. Production: `src/lib/db` kicks `ensureDbReady`
 * on import.
 *
 * Vite awaiting the hook puts this on time-to-first-render, so an app with no
 * migrations — no schema to apply — skips it entirely rather than paying for a
 * PGLite instance it never queries.
 */
function pgliteBootstrapPlugin(): Plugin {
  return {
    name: "app-builder:pglite-bootstrap",
    apply: "serve",
    async configureServer(server) {
      if (!hasGlobbedMigrations(server.config.root)) return;
      try {
        const mod = (await server.ssrLoadModule("/src/lib/db.ts")) as {
          ensureDbReady?: () => Promise<void>;
        };
        if (typeof mod.ensureDbReady === "function") {
          await mod.ensureDbReady();
        }
      } catch (err) {
        console.error("[app-builder] DB bootstrap failed:", err);
        throw err;
      }
    },
  };
}

/**
 * Live-preview OAuth popup — handled HERE so the agent never has to create a
 * `/auth/popup` route (and cannot break it by scaffolding a React page that
 * paints the full app shell in the popup).
 *
 * `signIn` (client.ts) opens `/auth/popup?providerId=…` in a top-level window.
 * This middleware runs before TanStack Start, calls `handleAuthPopupRequest`,
 * and returns the 302 / completion HTML. Deployed apps do not use the popup
 * (full-page OAuth redirect), so `apply: "serve"` is enough.
 */
function authPopupPlugin(): Plugin {
  return {
    name: "app-builder:auth-popup",
    apply: "serve",
    configureServer(server) {
      // Register immediately (not in a returned post-hook) so we run BEFORE
      // TanStack Start / the SPA HTML fallback. A model-authored
      // `src/routes/auth/popup.tsx` React page must never win this path.
      server.middlewares.use(async (req, res, next) => {
        try {
          const rawUrl = req.url ?? "";
          const pathOnly = rawUrl.split("?", 1)[0] ?? "";
          if (pathOnly !== "/auth/popup") {
            next();
            return;
          }
          if ((req.method ?? "GET").toUpperCase() !== "GET") {
            res.statusCode = 405;
            res.setHeader("content-type", "text/plain; charset=utf-8");
            res.end("Method Not Allowed");
            return;
          }

          const host = String(
            req.headers["x-forwarded-host"] ?? req.headers.host ?? "localhost:8080",
          );
          const proto = String(
            req.headers["x-forwarded-proto"] ??
              ((req.socket as { encrypted?: boolean } | undefined)?.encrypted ? "https" : "http"),
          );
          const requestHeaders = new Headers();
          for (const [key, value] of Object.entries(req.headers)) {
            if (value === undefined) continue;
            if (Array.isArray(value)) {
              for (const v of value) requestHeaders.append(key, v);
            } else {
              requestHeaders.set(key, value);
            }
          }
          // Ensure Host is the public preview host so Better Auth's dynamic
          // baseURL / redirect_uri match the popup origin.
          if (!requestHeaders.has("host")) requestHeaders.set("host", host);

          const request = new Request(`${proto}://${host}${rawUrl}`, {
            method: "GET",
            headers: requestHeaders,
          });

          const mod = (await server.ssrLoadModule("/src/lib/auth/popup.server.ts")) as {
            handleAuthPopupRequest: (req: Request) => Promise<Response>;
          };
          const response = await mod.handleAuthPopupRequest(request);

          res.statusCode = response.status;
          // Preserve multiple Set-Cookie headers (OAuth state + session).
          const setCookies =
            typeof response.headers.getSetCookie === "function"
              ? response.headers.getSetCookie()
              : [];
          response.headers.forEach((value, key) => {
            if (key.toLowerCase() === "set-cookie") return;
            res.setHeader(key, value);
          });
          for (const cookie of setCookies) {
            res.appendHeader("set-cookie", cookie);
          }
          const body = Buffer.from(await response.arrayBuffer());
          res.end(body);
        } catch (err) {
          console.error("[app-builder] /auth/popup handler failed:", err);
          if (!res.headersSent) {
            res.statusCode = 500;
            res.setHeader("content-type", "text/plain; charset=utf-8");
            res.end("auth popup failed");
          }
        }
      });
    },
  };
}

// `0.0.0.0:8080` is the live-preview contract — don't change host/port.
// The dev server starts once `src/router.tsx` and `src/routes/` exist — see
// AGENTS.md § "First scaffold".
export default defineConfig(({ command, isPreview }) => ({
  server: {
    host: "0.0.0.0",
    port: 8080,
    strictPort: true,
  },
  preview: {
    host: "127.0.0.1",
    port: 8081,
    strictPort: true,
  },
  resolve: { tsconfigPaths: true },
  define: {
    __APP_VERSION__: JSON.stringify(buildInfo.version),
    __APP_COMMIT__: JSON.stringify(buildInfo.commit),
    __APP_BUILT_AT__: JSON.stringify(buildInfo.builtAt),
  },
  plugins: [
    pgliteBootstrapPlugin(),
    localStorageDevPlugin(),
    ingestDevPlugin(),
    {
      name: "looktag-provider-boot",
      configureServer(server) {
        let pending: Promise<void> | undefined;
        const seedDevCatalog = () => {
          if ((process.env.NODE_ENV ?? "").trim() === "production") return Promise.resolve();
          pending ??= (async () => {
            const database = (await server.ssrLoadModule("/src/lib/db.ts")) as {
              getSql: () => Promise<{ query: (text: string, params?: unknown[]) => Promise<unknown[]> }>;
            };
            const looks = (await server.ssrLoadModule("/src/lib/looks/looks-shared.ts")) as {
              seedCatalog: (sql: object) => Promise<void>;
            };
            const crops = (await server.ssrLoadModule("/scripts/backfill-look-crops.mjs")) as {
              backfillLookCrops: (sql: object) => Promise<unknown>;
            };
            const variants = (await server.ssrLoadModule("/src/lib/looks/image-variants.ts")) as {
              requestPhotoMigrationEnabled: (env: NodeJS.ProcessEnv) => boolean;
            };
            const sql = await database.getSql();
            await looks.seedCatalog(sql);
            await crops.backfillLookCrops(sql);
            if (variants.requestPhotoMigrationEnabled(process.env)) {
              const photos = (await server.ssrLoadModule("/src/lib/looks/migrate-photos.server.ts")) as {
                migrateLookPhotos: (sql: object) => Promise<unknown>;
              };
              await photos.migrateLookPhotos(sql);
            }
          })().catch((error: unknown) => {
            pending = undefined;
            throw error;
          });
          return pending;
        };
        server.middlewares.use((_req, _res, next) => {
          void seedDevCatalog().then(
            () => next(),
            (error: unknown) => next(error instanceof Error ? error : new Error("Catalog seed failed")),
          );
        });
        return async () => {
          const { bootProviders } = await import("./src/lib/providers/boot.ts");
          bootProviders();
          void seedDevCatalog();
        };
      },
    },
    // Before tanstackStart so /auth/popup never falls through to the SPA.
    authPopupPlugin(),
    // Dev-only /__app-env, read by scripts/check-auth-invariant.mjs.
    appEnvPlugin(),
    bakePreviewEnvPlugin(),
    // PWA head + ?install=1 tutorial page; runs before Start/Nitro.
    grokPwaPlugin(),
    tailwindcss(),
    tanstackStart(),
    ...(command === "build" || isPreview
      ? [
          nitro({
            // Node by default (`node .output/server/index.mjs`). Set
            // NITRO_PRESET=vercel (or any other Nitro host) when you want
            // a provider-specific build. Vercel CI sets VERCEL=1 for you.
            preset: resolveNitroPreset(),
            // Auto-registers server/middleware/* (the PWA install page +
            // manifest + head-tag middleware). Nitro v3 defaults serverDir to
            // false, so removing this silently unwires /?install=1 on deploys.
            serverDir: "./server",
          }),
          pgliteAssetsPlugin(),
        ]
      : []),
    viteReact(),
  ],
}));
