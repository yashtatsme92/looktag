import { before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { openMemoryPglite, type EmbeddedDb } from "../providers/db/pglite.ts";
import { pendingMigrations } from "../../../scripts/migration-plan.mjs";
import type { Sql } from "../providers/db/types.ts";
import { createFeedbackLimiter } from "./rate-limit.ts";
import { armFeedbackSendFailure, submitFeedback } from "../../server/services/feedback.ts";

const CANARY_IP = "203.0.113.44";
const CANARY_COOKIE = "looktag_session=cookie-canary-value";
const NOW = new Date("2026-06-01T12:00:00.000Z");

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
  const again = files.get("0019_feedback.sql");
  if (again) await pg.exec(again);
  return toSql(pg);
}

function payload(message = "A calmer way to save a look for later.") {
  return {
    type: "idea",
    message,
    surface: "desktop",
    openedAt: NOW.getTime() - 4000,
    pageUrl: "/login",
    viewport: "1280x800",
    locale: "en-GB",
    company: "",
  };
}

describe("feedback storage", () => {
  let sql: Sql;

  before(async () => {
    sql = await openDb();
    await sql`
      insert into "user" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
      values ('user-a', 'Ada Lovelace', 'ada@example.com', true, now(), now())
    `;
    await sql`
      insert into profiles (user_id, display_name, handle)
      values ('user-a', 'Ada Lovelace', 'ada')
    `;
  });

  async function rows() {
    return sql<Record<string, unknown>>`select * from feedback order by created_at asc`;
  }

  it("stores a guest row and an escaped plain-text email with no ip or cookie", async () => {
    const sent: Array<{ text?: string; html?: string; replyTo?: string; subject: string; to: string }> = [];
    const result = await submitFeedback(sql, { ...payload("<script>alert(1)</script> and more text"), replyEmail: "guest@example.com" }, {
      now: NOW,
      ip: CANARY_IP,
      user: null,
      limiter: createFeedbackLimiter(),
      send: async (message) => {
        sent.push(message);
      },
      version: "2.5.62",
      commit: "abc123",
      userAgent: "Safari",
      env: { FEEDBACK_TO: "feedback@thelooktag.com" },
    });
    assert.equal(result.status, "ok");
    const stored = await rows();
    assert.equal(stored.length, 1);
    assert.equal(stored[0]?.user_id, null);
    assert.equal(stored[0]?.reply_email, "guest@example.com");
    const packed = JSON.stringify(stored[0]);
    assert.equal(packed.includes(CANARY_IP), false);
    assert.equal(packed.includes(CANARY_COOKIE), false);
    assert.equal(sent.length, 1);
    assert.equal(sent[0]?.to, "feedback@thelooktag.com");
    assert.equal(sent[0]?.replyTo, "guest@example.com");
    assert.equal(sent[0]?.html, undefined);
    assert.match(sent[0]?.subject ?? "", /^\[Looktag feedback\] Idea: /);
    const escaped = "&" + "lt;script" + "&" + "gt;";
    assert.match(sent[0]?.text ?? "", new RegExp(`Message: ${escaped.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}alert\\(1\\)`));
    assert.equal((sent[0]?.text ?? "").includes("<script>"), false);
    assert.match(sent[0]?.text ?? "", /From: guest/);
    assert.equal((sent[0]?.text ?? "").includes(CANARY_IP), false);
    assert.equal((sent[0]?.text ?? "").includes(CANARY_COOKIE), false);
  });

  it("attaches the signed-in username, user id, and reply-to", async () => {
    const sent: Array<{ text?: string; replyTo?: string }> = [];
    const result = await submitFeedback(sql, payload("Signed in note about the feed ranking."), {
      now: new Date(NOW.getTime() + 1000),
      ip: CANARY_IP,
      user: { id: "user-a", email: "ada@example.com" },
      limiter: createFeedbackLimiter(),
      send: async (message) => {
        sent.push(message);
      },
      version: "2.5.62",
      commit: "abc123",
      userAgent: "Safari",
    });
    assert.equal(result.status, "ok");
    const stored = await sql<{ user_id: string; username: string; reply_email: string | null }>`
      select user_id, username, reply_email from feedback where user_id = 'user-a'
    `;
    assert.equal(stored[0]?.username, "ada");
    assert.equal(stored[0]?.reply_email, null);
    assert.match(sent[0]?.text ?? "", /From: @ada/);
    assert.match(sent[0]?.text ?? "", /User id: user-a/);
    assert.equal(sent[0]?.replyTo, "ada@example.com");
  });

  it("does not store a honeypot or a too-fast submit", async () => {
    const beforeCount = (await rows()).length;
    const limiter = createFeedbackLimiter();
    const honeypot = await submitFeedback(sql, { ...payload(), company: "acme" }, {
      now: NOW,
      ip: CANARY_IP,
      user: null,
      limiter,
      send: async () => {
        throw new Error("should not send");
      },
      version: "2.5.62",
      commit: "abc",
      userAgent: "",
    });
    const fast = await submitFeedback(sql, { ...payload(), openedAt: NOW.getTime() }, {
      now: NOW,
      ip: CANARY_IP,
      user: null,
      limiter,
      send: async () => {
        throw new Error("should not send");
      },
      version: "2.5.62",
      commit: "abc",
      userAgent: "",
    });
    assert.equal(honeypot.status, "ignored");
    assert.equal(fast.status, "ignored");
    assert.equal((await rows()).length, beforeCount);
  });

  it("returns 400 cases without storing and 429 on the sixth hour", async () => {
    const beforeCount = (await rows()).length;
    const limiter = createFeedbackLimiter();
    const ctx = {
      now: new Date(NOW.getTime() + 2000),
      ip: "198.51.100.8",
      user: { id: "user-a", email: "ada@example.com" },
      limiter,
      send: async () => undefined,
      version: "2.5.62",
      commit: "abc",
      userAgent: "",
    };
    assert.equal((await submitFeedback(sql, { ...payload("short"), message: "nope" }, ctx)).status, "invalid");
    assert.equal(
      (await submitFeedback(sql, payload("see https://a.example https://b.example https://c.example www.d.example now"), ctx)).status,
      "invalid",
    );
    assert.equal((await rows()).length, beforeCount);
    for (let n = 0; n < 5; n += 1) {
      const result = await submitFeedback(sql, payload(`Hourly note number ${n} is long enough.`), {
        ...ctx,
        now: new Date(NOW.getTime() + 3000 + n),
      });
      assert.equal(result.status, "ok");
    }
    const limited = await submitFeedback(sql, payload("This sixth note should be limited now."), ctx);
    assert.equal(limited.status, "limited");
    const hourRows = await sql<{ n: string }>`select count(*)::text as n from feedback where message like 'Hourly note%'`;
    assert.equal(hourRows[0]?.n, "5");
  });

  it("stores the row when mail is off or the provider throws", async () => {
    const calls: number[] = [];
    const off = await submitFeedback(sql, payload("Store this even when mail is off."), {
      now: new Date(NOW.getTime() + 10_000),
      ip: CANARY_IP,
      user: null,
      limiter: createFeedbackLimiter(),
      send: async () => {
        calls.push(1);
      },
      version: "2.5.62",
      commit: "abc",
      userAgent: "",
      env: { FEEDBACK_EMAIL: "off" },
    });
    assert.equal(off.status, "ok");
    if (off.status === "ok") assert.equal(off.email, null);
    assert.deepEqual(calls, []);

    const thrown = await submitFeedback(sql, payload("Store this when the provider throws."), {
      now: new Date(NOW.getTime() + 11_000),
      ip: "198.51.100.20",
      user: null,
      limiter: createFeedbackLimiter(),
      send: async () => {
        throw new Error("provider down");
      },
      version: "2.5.62",
      commit: "abc",
      userAgent: "",
    });
    assert.equal(thrown.status, "send_failed");
    const kept = await sql<{ message: string }>`select message from feedback where message = 'Store this when the provider throws.'`;
    assert.equal(kept.length, 1);

    const env = { FEEDBACK_CAPTURE: "1", NODE_ENV: "test", FEEDBACK_TO: "feedback@thelooktag.com" };
    assert.equal(armFeedbackSendFailure(env), true);
    let armedCalls = 0;
    const armed = await submitFeedback(sql, payload("Store this when the next send is armed to fail."), {
      now: new Date(NOW.getTime() + 12_000),
      ip: "198.51.100.21",
      user: null,
      limiter: createFeedbackLimiter(),
      send: async () => {
        armedCalls += 1;
      },
      version: "2.5.62",
      commit: "abc",
      userAgent: "",
      env,
    });
    assert.equal(armed.status, "send_failed");
    assert.equal(armedCalls, 0);
  });

  it("purges rows older than 12 months", async () => {
    await sql`
      insert into feedback (id, type, message, created_at)
      values ('old-row', 'idea', 'This note is thirteen months old today.', now() - interval '13 months')
    `;
    await submitFeedback(sql, payload("A fresh note that purges the old one."), {
      now: new Date(),
      ip: "198.51.100.30",
      user: null,
      limiter: createFeedbackLimiter(),
      send: async () => undefined,
      version: "2.5.62",
      commit: "abc",
      userAgent: "",
    });
    const old = await sql`select id from feedback where id = 'old-row'`;
    assert.equal(old.length, 0);
  });
});
