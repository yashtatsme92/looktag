import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { openMemoryPglite, type EmbeddedDb } from "../providers/db/pglite.ts";
import { pendingMigrations } from "../../../scripts/migration-plan.mjs";
import type { Sql } from "../providers/db/types.ts";
import { createFeedbackLimiter } from "./rate-limit.ts";
import { deliverFeedback } from "../../server/services/feedback.ts";
import { RESEND_EMAILS_URL } from "../providers/email/resend.ts";

const NOW = new Date("2026-06-01T12:00:00.000Z");
const ENV_KEYS = ["EMAIL_PROVIDER", "RESEND_API_KEY", "EMAIL_FROM", "FEEDBACK_EMAIL", "FEEDBACK_TO"] as const;
const savedEnv = new Map<string, string | undefined>();

function toSql(pg: EmbeddedDb): Sql {
  const sql = (async <T = Record<string, unknown>>(strings: TemplateStringsArray, ...values: unknown[]) => {
    let text = strings[0] ?? "";
    for (let index = 0; index < values.length; index += 1) {
      text += `$${index + 1}${strings[index + 1] ?? ""}`;
    }
    const result = await pg.query<T>(text, values);
    return result.rows;
  }) as Sql;
  sql.query = async <T = Record<string, unknown>>(text: string, params: unknown[] = []) => {
    const result = await pg.query<T>(text, params);
    return result.rows;
  };
  return sql;
}

async function openDb(): Promise<Sql> {
  const pg = await openMemoryPglite({ 20: (value: string) => Number(value) });
  await pg.waitReady;
  const dir = path.join(process.cwd(), "migrations");
  const names = (await readdir(dir)).filter((name) => name.endsWith(".sql"));
  const files = new Map<string, string>();
  for (const name of names) files.set(name, await readFile(path.join(dir, name), "utf8"));
  for (const file of pendingMigrations([...files.keys()], [])) {
    const source = files.get(file.name);
    if (source) await pg.exec(source);
  }
  return toSql(pg);
}

function payload(message: string, openedAt: number | null = NOW.getTime() - 4000) {
  const body: Record<string, unknown> = {
    type: "idea",
    message,
    surface: "desktop",
    pageUrl: "/",
    viewport: "1280x800",
    locale: "en-GB",
    company: "",
  };
  if (openedAt !== null) body.openedAt = openedAt;
  return body;
}

function ctx(ip: string) {
  return {
    now: NOW,
    ip,
    user: null,
    limiter: createFeedbackLimiter(),
    version: "2.5.63",
    commit: "abc",
    userAgent: "",
  };
}

describe("feedback mail result", () => {
  let sql: Sql;
  let calls: Array<{ url: string; init: RequestInit | undefined }>;
  let originalFetch: typeof fetch;

  before(async () => {
    sql = await openDb();
    for (const key of ENV_KEYS) savedEnv.set(key, process.env[key]);
  });

  after(() => {
    for (const key of ENV_KEYS) {
      const value = savedEnv.get(key);
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    if (originalFetch) globalThis.fetch = originalFetch;
  });

  function mockFetch() {
    calls = [];
    originalFetch = globalThis.fetch;
    globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), init });
      return new Response("{}", { status: 200 });
    }) as typeof fetch;
  }

  it("sends with resend when the form was open long enough", async () => {
    process.env.EMAIL_PROVIDER = "resend";
    process.env.RESEND_API_KEY = "re_test_key";
    delete process.env.FEEDBACK_EMAIL;
    mockFetch();
    try {
      const result = await deliverFeedback(
        sql,
        payload("A calmer way to save a look for later."),
        ctx("203.0.113.10"),
      );
      assert.equal(result.status, 200);
      assert.deepEqual(result.body, { ok: true, emailed: true, stored: true });
      assert.equal(calls.length, 1);
      assert.equal(calls[0]?.url, RESEND_EMAILS_URL);
      const headers = new Headers(calls[0]?.init?.headers);
      assert.equal(headers.get("authorization")?.startsWith("Bearer "), true);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("returns emailed false for a short or missing open and does not call the provider", async () => {
    process.env.EMAIL_PROVIDER = "resend";
    process.env.RESEND_API_KEY = "re_test_key";
    mockFetch();
    const info: string[] = [];
    const originalInfo = console.info;
    console.info = (...args: unknown[]) => {
      info.push(args.map(String).join(" "));
    };
    try {
      const fast = await deliverFeedback(
        sql,
        payload("This was opened too quickly to be a person.", NOW.getTime() - 1000),
        ctx("203.0.113.11"),
      );
      const missing = await deliverFeedback(
        sql,
        payload("This note never said when the form opened.", null),
        ctx("203.0.113.12"),
      );
      assert.equal(fast.status, 200);
      assert.deepEqual(fast.body, { ok: true, emailed: false, stored: false });
      assert.equal(missing.status, 200);
      assert.deepEqual(missing.body, { ok: true, emailed: false, stored: false });
      assert.equal(calls.length, 0);
      assert.match(info.join("\n"), /\[feedback\] ignored/);
    } finally {
      console.info = originalInfo;
      globalThis.fetch = originalFetch;
    }
  });

  it("uses console when EMAIL_PROVIDER is unset and reads env at call time", async () => {
    delete process.env.EMAIL_PROVIDER;
    delete process.env.RESEND_API_KEY;
    delete process.env.FEEDBACK_EMAIL;
    mockFetch();
    const info: string[] = [];
    const originalInfo = console.info;
    console.info = (...args: unknown[]) => {
      info.push(args.map(String).join(" "));
    };
    try {
      const consoleResult = await deliverFeedback(
        sql,
        payload("Please keep the feed quiet in the morning."),
        ctx("203.0.113.13"),
      );
      assert.equal(consoleResult.status, 200);
      assert.deepEqual(consoleResult.body, { ok: true, emailed: true, stored: true });
      assert.equal(calls.length, 0);
      assert.match(info.join("\n"), /\[email\] sending with console/);

      process.env.EMAIL_PROVIDER = "resend";
      process.env.RESEND_API_KEY = "re_test_key";
      const resendResult = await deliverFeedback(
        sql,
        payload("The same process should notice the provider change."),
        ctx("203.0.113.14"),
      );
      assert.deepEqual(resendResult.body, { ok: true, emailed: true, stored: true });
      assert.equal(calls.length, 1);
      assert.match(info.join("\n"), /\[email\] sending with resend/);
    } finally {
      console.info = originalInfo;
      globalThis.fetch = originalFetch;
    }
  });
});
