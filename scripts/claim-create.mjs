#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { createServer } from "vite";
import { openDedicatedPool } from "../src/lib/providers/db/postgres.ts";
import { parseArgs } from "./claim-create-args.mjs";

function required(options, key) {
  const value = options[key];
  if (typeof value !== "string" || !value.trim()) throw new Error(`--${key} is required`);
  return value.trim();
}

function claimUrl(token, options) {
  const base = options["base-url"] || process.env.APP_URL || "https://thelooktag.com";
  const url = new URL(`/preview/${token}`, base);
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("--base-url must use HTTP or HTTPS");
  return url.toString();
}

const root = process.cwd();
let vite;
async function loadAdminServices() {
  vite ??= await createServer({
    configFile: false,
    root,
    resolve: { alias: { "@": `${root}/src` } },
    server: { middlewareMode: true, watch: null, hmr: false },
    appType: "custom",
    logLevel: "silent",
  });
  const [admin, photos, storageModule, variants] = await Promise.all([
    vite.ssrLoadModule("/src/server/services/claims-admin.ts"),
    vite.ssrLoadModule("/src/lib/looks/photo-store.server.ts"),
    vite.ssrLoadModule("/src/lib/providers/storage/index.ts"),
    vite.ssrLoadModule("/src/lib/looks/image-variants.ts"),
  ]);
  return { admin, photos, store: storageModule.storage(), variants };
}

function toSql(client) {
  const sql = async (strings, ...values) => {
    let text = strings[0] ?? "";
    for (let index = 0; index < values.length; index += 1) text += `$${index + 1}${strings[index + 1] ?? ""}`;
    return (await client.query(text, values)).rows;
  };
  sql.query = async (text, params = []) => (await client.query(text, params)).rows;
  return sql;
}

async function execute(command, options, sql, services) {
  const { admin, photos, store, variants } = services;
  if (command === "create") {
    const bytes = new Uint8Array(await readFile(required(options, "photo")));
    const pieces = options.pieces ?? [];
    if (!pieces.length) throw new Error("Provide at least one --piece JSON value.");
    await sql`begin`;
    try {
      const created = await admin.createClaim(sql, {
        photo: bytes,
        title: required(options, "title"),
        caption: options.caption,
        pieces,
        moods: options.moods?.split(",").map((mood) => mood.trim()).filter(Boolean),
        handle: required(options, "handle"),
        ...(options.open === true ? { open: true, email: null } : { email: required(options, "email") }),
        sourceUrl: required(options, "source"),
        credit: options.credit,
        consentNote: options["consent-note"],
      }, {
        storePhoto: async (lookId, imageBytes) => {
          const saved = await photos.storeLookPhoto(lookId, imageBytes, store);
          return { imageSrc: saved.imageSrc, variantsJson: JSON.stringify(saved.stored) };
        },
      });
      await sql`commit`;
      console.log(claimUrl(created.token, options));
      return;
    } catch (error) {
      await sql`rollback`;
      throw error;
    }
  }
  if (command === "revoke") {
    await admin.revokeClaim(sql, required(options, "id"));
    console.log("Claim revoked.");
    return;
  }
  if (command === "reissue") {
    const { token } = await admin.reissueClaim(sql, required(options, "id"));
    console.log(claimUrl(token, options));
    return;
  }
  if (command === "list") {
    const rows = await admin.listClaims(sql);
    console.log(JSON.stringify(rows, null, 2));
    return;
  }
  if (command === "cleanup") {
    const result = await admin.cleanupClaims(sql, {
      apply: options.apply === true,
      deletePhotos: async (raw, gallery) => {
        const { deleteLookPhotoSet } = photos;
        await deleteLookPhotoSet(raw, gallery ?? null, store);
      },
    });
    console.log(JSON.stringify(result, null, 2));
    return;
  }
  throw new Error("Usage: claim-create.mjs create|revoke|reissue|list|cleanup [options]");
}

async function main() {
  const { command, options } = parseArgs(process.argv.slice(2));
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) throw new Error("DATABASE_URL is required.");
  const pool = openDedicatedPool(databaseUrl);
  const client = await pool.connect();
  try {
    const services = await loadAdminServices();
    await execute(command, options, toSql(client), services);
  } finally {
    client.release();
    await pool.end();
    await vite?.close();
  }
}

if (process.argv[1]?.endsWith("claim-create.mjs")) {
  main().catch((error) => {
    console.error(`[claim] ${error instanceof Error ? error.message : "Command failed."}`);
    process.exitCode = 1;
  });
}
