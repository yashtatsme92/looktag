import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createServer as createVite } from "vite";
import { createHash, randomBytes } from "node:crypto";

let vite;
let sql;
let admin;
let claims;
let base;

const stamp = randomBytes(5).toString("hex");
const users = {
  plain: `open-plain-${stamp}`,
  other: `open-other-${stamp}`,
  google: `open-google-${stamp}`,
  limit: `open-limit-${stamp}`,
};
const emailDetail = (email) => "email:" + createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
let n = 0;

async function openClaim(extra = {}) {
  n += 1;
  return admin.createClaim(sql, {
    photo: new Uint8Array([1, 2, 3]),
    title: `Open look ${n}`,
    pieces: [{ x: 0.4, y: 0.6, name: "Cardigan", url: "https://shop.example/cardigan" }],
    handle: `opencreator${stamp}`,
    open: true,
    sourceUrl: "https://social.example/post/open",
    credit: "Photo by @creator",
    ...extra,
  }, { now: Date.now(), storePhoto: async () => ({ imageSrc: "/claim/open.jpg", variantsJson: "" }) });
}

async function rewindResend(claimId) {
  await sql`update look_claims set otp_last_sent_at = now() - interval '2 minutes' where id = ${claimId}`;
}

describe("open look claim (no target email)", { timeout: 180_000 }, () => {
  before(async () => {
    process.env.DB_PROVIDER = "pglite";
    process.env.LOOKTAG_ALLOW_EPHEMERAL_DB = "1";
    process.env.VITE_AUTH_ENABLED = "true";
    process.env.EMAIL_PROVIDER = "console";
    vite = await createVite({ server: { host: "127.0.0.1", port: 0 }, logLevel: "silent" });
    const database = await vite.ssrLoadModule("/src/lib/db.ts");
    sql = await database.getSql();
    admin = await vite.ssrLoadModule("/src/server/services/claims-admin.ts");
    claims = await vite.ssrLoadModule("/src/server/services/claims.ts");
    for (const [key, id] of Object.entries(users)) {
      await sql.query(
        `insert into "user" ("id","name","email","emailVerified") values ($1,$2,$3,$4)`,
        [id, `Open ${key}`, `${key}-${stamp}@example.com`, key === "google"],
      );
    }
    await sql`insert into "account" ("id", "accountId", "providerId", "userId", "updatedAt")
      values (${`acc-${stamp}`}, ${`g-${stamp}`}, 'google', ${users.google}, now())`;
    await vite.listen();
    base = `http://127.0.0.1:${vite.httpServer.address().port}`;
  });

  after(async () => {
    await vite?.close();
  });

  it("creates an open claim, sends the code to the entered email and claims once", async () => {
    const look = await openClaim();
    const row = await sql`select target_email, token_hash from look_claims where id = ${look.claimId}`;
    assert.equal(row[0].target_email, null);
    assert.notEqual(row[0].token_hash, look.token);

    const preview = await claims.readClaimPreview(sql, look.token);
    assert.equal(preview.status, "valid");
    assert.equal(preview.open, true);
    assert.equal(preview.maskedEmail, "");
    const page = await fetch(`${base}/preview/${look.token}`);
    assert.equal(page.status, 200);
    assert.match(page.headers.get("x-robots-tag") ?? "", /noindex/i);
    assert.equal(page.headers.get("cache-control"), "no-store");

    const mail = [];
    const mailer = async (message) => { mail.push(message); };
    assert.deepEqual(await claims.startClaim(sql, look.token, users.plain, { code: "123456", mail: mailer }), { result: "email_required" });
    await assert.rejects(claims.startClaim(sql, look.token, users.plain, { code: "123456", mail: mailer }, { email: "not-an-email" }), /valid email/);
    const entered = `Me.${stamp}@Example.com`;
    const sent = await claims.startClaim(sql, look.token, users.plain, { code: "123456", mail: mailer }, { email: entered });
    assert.deepEqual(sent, { result: "code_sent", maskedEmail: "m***@e***.com" });
    assert.equal(mail.length, 1);
    assert.equal(mail[0].to, entered.toLowerCase());
    assert.match(mail[0].text, /123456/);

    // Someone else holding the link can't use the first person's code.
    assert.equal((await claims.confirmClaim(sql, look.token, users.other, "123456")).result, "code_expired");
    assert.equal((await claims.confirmClaim(sql, look.token, users.plain, "000000")).result, "code_wrong");
    const events = await sql`select event, detail from look_claim_events where claim_id = ${look.claimId} and event in ('otp_sent','otp_failed') order by id`;
    assert.deepEqual(events.map((e) => e.detail), [emailDetail(entered), emailDetail(entered), emailDetail(entered)].slice(0, events.length));
    assert.equal(events.some((e) => e.detail.includes("@")), false);

    assert.deepEqual(await claims.confirmClaim(sql, look.token, users.plain, "123456"), { result: "claimed", lookId: look.lookId });
    const claimed = await sql`
      select l.user_id, l.published, c.claimed_email, c.target_email, c.used_by
      from look_claims c join looks l on l.id = c.look_id where c.id = ${look.claimId}
    `;
    assert.equal(claimed[0].user_id, users.plain);
    assert.equal(claimed[0].published, false);
    assert.equal(claimed[0].claimed_email, entered.toLowerCase());
    assert.equal(claimed[0].target_email, null);

    // Single use: the token can't be reused by anyone.
    assert.equal((await claims.readClaimPreview(sql, look.token)).status, "used");
    assert.equal((await claims.startClaim(sql, look.token, users.other, { code: "654321", mail: mailer }, { email: "x@example.com" })).result, "unavailable");
    assert.equal((await claims.confirmClaim(sql, look.token, users.plain, "123456")).result, "unavailable");
    assert.equal((await claims.resendClaimCode(sql, look.token, users.plain, { mail: mailer })).result, "unavailable");
    assert.equal(mail.length, 1);
  });

  it("rate-limits resends per claim and resends only to the address this user entered", async () => {
    const look = await openClaim();
    const mail = [];
    const mailer = async (message) => { mail.push(message); };
    const email = `resend-${stamp}@example.com`;
    assert.equal((await claims.startClaim(sql, look.token, users.plain, { code: "111111", mail: mailer }, { email })).result, "code_sent");
    await assert.rejects(claims.resendClaimCode(sql, look.token, users.plain, { code: "222222", mail: mailer }), /Wait a minute/);
    // Another user has no pending address of their own.
    assert.equal((await claims.resendClaimCode(sql, look.token, users.other, { code: "222222", mail: mailer })).result, "email_required");
    await rewindResend(look.claimId);
    const resent = await claims.resendClaimCode(sql, look.token, users.plain, { code: "222222", mail: mailer });
    assert.deepEqual(resent, { result: "code_sent", maskedEmail: "r***@e***.com" });
    assert.equal(mail.at(-1).to, email);
    // Switch addresses so the per-claim cap (not the per-email cap) is what stops the 6th code.
    const second = `second-${stamp}@example.com`;
    for (let i = 0; i < 3; i++) {
      await rewindResend(look.claimId);
      assert.equal((await claims.resendClaimCode(sql, look.token, users.plain, { code: "333333", mail: mailer }, { email: second })).result, "code_sent");
    }
    assert.equal(mail.at(-1).to, second);
    await rewindResend(look.claimId);
    await assert.rejects(
      claims.resendClaimCode(sql, look.token, users.plain, { code: "444444", mail: mailer }, { email: `third-${stamp}@example.com` }),
      /Too many codes for this link/,
    );
    assert.equal(mail.length, 5);
  });

  it("limits codes and wrong attempts per entered email across claims", async () => {
    const mailer = async () => {};
    const email = `victim-${stamp}@example.com`;
    for (let i = 0; i < 5; i++) {
      const look = await openClaim();
      assert.equal((await claims.startClaim(sql, look.token, users.limit, { code: "121212", mail: mailer }, { email })).result, "code_sent");
    }
    const sixth = await openClaim();
    await assert.rejects(
      claims.startClaim(sql, sixth.token, users.limit, { code: "121212", mail: mailer }, { email: email.toUpperCase() }),
      /Too many codes for this email/,
    );
    // A different address on the same claim still works.
    assert.equal((await claims.startClaim(sql, sixth.token, users.limit, { code: "131313", mail: mailer }, { email: `other-${stamp}@example.com` })).result, "code_sent");

    const guessed = `guess-${stamp}@example.com`;
    const first = await openClaim();
    const second = await openClaim();
    assert.equal((await claims.startClaim(sql, first.token, users.limit, { code: "141414", mail: mailer }, { email: guessed })).result, "code_sent");
    for (let i = 0; i < 3; i++) assert.equal((await claims.confirmClaim(sql, first.token, users.limit, "000000")).result, "code_wrong");
    assert.equal((await claims.startClaim(sql, second.token, users.limit, { code: "151515", mail: mailer }, { email: guessed })).result, "code_sent");
    assert.equal((await claims.confirmClaim(sql, second.token, users.limit, "000000")).result, "code_wrong");
    assert.equal((await claims.confirmClaim(sql, second.token, users.limit, "000001")).result, "code_wrong");
    // 5 wrong codes for this address in 24h: locked across claims even though each claim has attempts left.
    assert.equal((await claims.confirmClaim(sql, second.token, users.limit, "151515")).result, "code_locked");
    const third = await openClaim();
    await assert.rejects(
      claims.startClaim(sql, third.token, users.limit, { code: "161616", mail: mailer }, { email: guessed }),
      /Too many wrong codes for this email/,
    );
  });

  it("lets a Google-verified account claim an open claim without a code and records its email", async () => {
    const look = await openClaim();
    const mail = [];
    const result = await claims.startClaim(sql, look.token, users.google, { mail: async (m) => { mail.push(m); } });
    assert.deepEqual(result, { result: "claimed", lookId: look.lookId });
    assert.equal(mail.length, 0);
    const rows = await sql`select c.claimed_email, l.user_id from look_claims c join looks l on l.id = c.look_id where c.id = ${look.claimId}`;
    assert.equal(rows[0].claimed_email, `google-${stamp}@example.com`);
    assert.equal(rows[0].user_id, users.google);
    const event = await sql`select detail from look_claim_events where claim_id = ${look.claimId} and event = 'claim'`;
    assert.equal(event[0].detail, "verified_email");
  });

  it("never completes an open claim through the skip path without an email", async () => {
    const look = await openClaim();
    const tokenHash = createHash("sha256").update(look.token).digest("hex");
    const rows = await sql`select look_claim_complete(${tokenHash}, ${users.plain}, 'x', null, true) as status`;
    assert.equal(rows[0].status, "code_expired");
    assert.equal((await claims.readClaimPreview(sql, look.token)).status, "valid");
  });

  it("keeps email and open mutually exclusive at creation", async () => {
    await assert.rejects(openClaim({ email: `both-${stamp}@example.com` }), /can't be used together/);
    await assert.rejects(openClaim({ open: false }), /--email must be an email address/);
  });
});
