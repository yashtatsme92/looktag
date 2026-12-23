import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createServer as createVite } from "vite";
import { randomBytes, randomUUID } from "node:crypto";

let vite;
let sql;
let admin;
let claims;
let owner;
let tracking;
let base;

const stamp = randomBytes(5).toString("hex");

describe("creator look claim", { timeout: 180_000 }, () => {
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
    owner = await vite.ssrLoadModule("/src/server/services/claims-owner.ts");
    tracking = await vite.ssrLoadModule("/src/server/services/piece-tracking.ts");
    await sql.query(
      `insert into "user" ("id","name","email","emailVerified") values ($1,$2,$3,false)`,
      [`claim-user-${stamp}`, "Claim Creator", `creator-${stamp}@example.com`],
    );
    await vite.listen();
    base = `http://127.0.0.1:${vite.httpServer.address().port}`;
  });

  after(async () => {
    await vite?.close();
  });

  it("keeps the preview private and transfers only a valid code claim", async () => {
    const look = await admin.createClaim(
      sql,
      {
        photo: new Uint8Array([1, 2, 3]),
        title: "Private coat",
        pieces: [{ x: 0.4, y: 0.6, name: "Wool coat", url: "https://shop.example/coat" }],
        handle: `claimcreator${stamp}`,
        email: `creator-${stamp}@example.com`,
        sourceUrl: "https://social.example/post/1",
        credit: "Photo: the creator",
      },
      {
        now: Date.now(),
        storePhoto: async () => ({ imageSrc: "/claim/photo.jpg", variantsJson: "" }),
      },
    );

    const before = await sql`
      select c.token_hash, l.user_id, l.published from look_claims c join looks l on l.id = c.look_id where c.id = ${look.claimId}
    `;
    assert.equal(before[0]?.token_hash.length, 64);
    assert.notEqual(before[0]?.token_hash, look.token);
    assert.equal(before[0]?.user_id, "claim-placeholder");
    assert.equal(before[0]?.published, false);

    const previewResponse = await fetch(`${base}/preview/${look.token}`);
    assert.equal(previewResponse.status, 200);
    assert.equal(previewResponse.headers.get("cache-control"), "no-store");
    assert.equal(previewResponse.headers.get("referrer-policy"), "no-referrer");
    assert.match(previewResponse.headers.get("x-robots-tag") ?? "", /noindex, nofollow, noarchive/i);
    const html = await previewResponse.text();
    assert.match(html, /Nothing is live yet/);
    assert.match(html, /Claim this look/);
    assert.match(html, /name="robots" content="noindex, nofollow, noarchive"/);
    assert.equal(html.includes('type="application/ld+json"'), false);
    assert.equal(/rel="canonical"/.test(html), false);

    const code = "004218";
    let sent = "";
    const started = await claims.startClaim(sql, look.token, `claim-user-${stamp}`, {
      code,
      mail: async ({ to, text }) => {
        assert.equal(to, `creator-${stamp}@example.com`);
        sent = text;
      },
    });
    assert.equal(started.result, "code_sent");
    assert.match(sent, new RegExp(code));

    const wrong = await claims.confirmClaim(sql, look.token, `claim-user-${stamp}`, "000000");
    assert.equal(wrong.result, "code_wrong");
    const confirmed = await claims.confirmClaim(sql, look.token, `claim-user-${stamp}`, code);
    assert.deepEqual(confirmed, { result: "claimed", lookId: look.lookId });

    const claimed = await sql`
      select user_id, published, credit_text from looks where id = ${look.lookId}
    `;
    assert.equal(claimed[0]?.user_id, `claim-user-${stamp}`);
    assert.equal(claimed[0]?.published, false);
    assert.equal(claimed[0]?.credit_text, "Photo: the creator");
    assert.equal((await claims.readClaimPreview(sql, look.token)).status, "used");

    const unpublished = await owner.readOwnedUnpublishedLook(sql, `claim-user-${stamp}`, look.lookId);
    assert.equal(unpublished?.title, "Private coat");
    const published = await owner.publishOwnedLook(sql, `claim-user-${stamp}`, look.lookId);
    assert.equal(published.id, look.lookId);
    const after = await sql`select published from looks where id = ${look.lookId}`;
    assert.equal(after[0]?.published, true);

    const pieceId = published.tags[0].id;
    await sql`
      insert into look_piece_view_dedup (look_id, piece_id, day, visitor_hash)
      values (${look.lookId}, ${pieceId}, current_date - 31, 'old'),
             (${look.lookId}, ${pieceId}, current_date - 30, 'boundary'),
             (${look.lookId}, ${pieceId}, current_date - 1, 'recent')
    `;
    const visitorId = randomUUID();
    assert.equal(await tracking.recordPieceEvents(sql, {
      lookId: look.lookId,
      pieceIds: [pieceId],
      event: "view",
      visitorId,
    }), 1);
    const retained = await sql`select visitor_hash from look_piece_view_dedup where look_id = ${look.lookId}`;
    assert.equal(retained.some((row) => row.visitor_hash === "old"), false);
    assert.equal(retained.some((row) => row.visitor_hash === "boundary"), true);
    assert.equal(retained.some((row) => row.visitor_hash === "recent"), true);
    assert.equal(await tracking.recordPieceEvents(sql, {
      lookId: look.lookId,
      pieceIds: [pieceId],
      event: "view",
      visitorId,
    }), 0);
    const deniedTracking = await fetch(`${base}/api/v1/piece-events`, {
      method: "POST",
      headers: { origin: base, "content-type": "application/json" },
      body: JSON.stringify({ lookId: look.lookId, pieceIds: [pieceId], event: "view" }),
    });
    assert.equal(deniedTracking.status, 202);
    assert.equal((await deniedTracking.json()).count, undefined);
    assert.equal(deniedTracking.headers.get("set-cookie"), null);

    for (const headers of [
      {
        origin: base,
        "content-type": "application/json",
        cookie: "lt_consent=denied; lt_consent_basis=explicit; lt_consent_v=1",
      },
      {
        origin: base,
        "content-type": "application/json",
        "cf-ipcountry": "US",
        "sec-gpc": "1",
        cookie: "lt_consent=granted; lt_consent_basis=notice; lt_consent_v=1",
      },
    ]) {
      const deniedResponse = await fetch(`${base}/api/v1/piece-events`, {
        method: "POST",
        headers,
        body: JSON.stringify({ lookId: look.lookId, pieceIds: [pieceId], event: "view" }),
      });
      assert.equal(deniedResponse.status, 202);
      assert.equal((await deniedResponse.json()).count, undefined);
      assert.equal(deniedResponse.headers.get("set-cookie"), null);
    }

    const consentCookie = "lt_consent=granted; lt_consent_basis=explicit; lt_consent_v=1";
    const originalNodeEnv = process.env.NODE_ENV;
    const originalPieceSecret = process.env.PIECE_VISITOR_SECRET;
    try {
      process.env.NODE_ENV = "production";
      delete process.env.PIECE_VISITOR_SECRET;
      for (const event of ["view", "save", "click"]) {
        const response = await fetch(`${base}/api/v1/piece-events`, {
          method: "POST",
          headers: { origin: base, "content-type": "application/json", cookie: consentCookie },
          body: JSON.stringify({ lookId: look.lookId, pieceIds: [pieceId], event }),
        });
        assert.equal(response.status, 202);
        assert.equal((await response.json()).count, undefined);
        assert.equal(response.headers.get("set-cookie"), null);
      }
    } finally {
      if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = originalNodeEnv;
      if (originalPieceSecret === undefined) delete process.env.PIECE_VISITOR_SECRET;
      else process.env.PIECE_VISITOR_SECRET = originalPieceSecret;
    }
    let visitorCookie = "";
    for (const [expectedCount, sendVisitorCookie] of [[1, false], [0, true], [1, false]]) {
      const response = await fetch(`${base}/api/v1/piece-events`, {
        method: "POST",
        headers: {
          origin: base,
          "content-type": "application/json",
          cookie: `${consentCookie}${sendVisitorCookie ? `; ${visitorCookie}` : ""}`,
        },
        body: JSON.stringify({
          lookId: look.lookId,
          pieceIds: [pieceId],
          event: "view",
          visitorId: randomUUID(),
        }),
      });
      assert.equal(response.status, 202);
      assert.equal((await response.json()).count, expectedCount);
      if (!sendVisitorCookie && !visitorCookie) {
        const setCookie = response.headers.get("set-cookie") ?? "";
        assert.match(setCookie, /(?:^|;)\s*Max-Age=2592000(?:;|$)/i);
        assert.match(setCookie, /(?:^|;)\s*Path=\/api\/v1\/piece-events(?:;|$)/i);
        assert.match(setCookie, /(?:^|;)\s*HttpOnly(?:;|$)/i);
        visitorCookie = setCookie.split(";")[0];
        assert.ok(visitorCookie);
      } else if (sendVisitorCookie) {
        assert.equal(response.headers.get("set-cookie"), null);
      }
    }
    const signedId = visitorCookie.slice("lt_piece_visitor=".length).split(".")[0];
    await sql`
      update look_piece_view_dedup set day = current_date - 1
      where look_id = ${look.lookId} and visitor_hash = ${tracking.hashVisitorId(signedId)}
    `;
    const returning = await fetch(`${base}/api/v1/piece-events`, {
      method: "POST",
      headers: { origin: base, "content-type": "application/json", cookie: `${consentCookie}; ${visitorCookie}` },
      body: JSON.stringify({ lookId: look.lookId, pieceIds: [pieceId], event: "view" }),
    });
    assert.equal((await returning.json()).count, 1);
    assert.equal(returning.headers.get("set-cookie"), null);
    for (const invalidCookie of ["lt_piece_visitor=invalid", "lt_piece_visitor="]) {
      const response = await fetch(`${base}/api/v1/piece-events`, {
        method: "POST",
        headers: { origin: base, "content-type": "application/json", cookie: `${consentCookie}; ${invalidCookie}` },
        body: JSON.stringify({ lookId: look.lookId, pieceIds: [pieceId], event: "view" }),
      });
      assert.equal(response.status, 202);
      assert.equal((await response.json()).count, undefined);
      assert.equal(response.headers.get("set-cookie"), null);
    }
    await tracking.recordPieceEvents(sql, { lookId: look.lookId, pieceIds: [pieceId], event: "save" });
    await tracking.recordPieceEvents(sql, { lookId: look.lookId, pieceIds: [pieceId], event: "click" });
    const stats = await tracking.readOwnedPieceStats(sql, `claim-user-${stamp}`);
    assert.equal(stats.length, 1);
    assert.deepEqual(
      { views: stats[0].views, saves: stats[0].saves, clicks: stats[0].clicks },
      { views: 4, saves: 1, clicks: 1 },
    );
  });

  it("keeps pin tap analytics when the piece is missing", async () => {
    const runtime = await vite.ssrLoadModule("/src/lib/analytics/runtime.ts");
    const { trackPieceTap } = await vite.ssrLoadModule("/src/lib/looks/piece-tracking.ts");
    const captured = [];
    runtime.bindAnalytics({
      init() {},
      capture(event, props) { captured.push({ event, props }); },
      identify() {},
      reset() {},
    });
    try {
      trackPieceTap({ id: "look-123" }, undefined);
      trackPieceTap({ id: "look-123" }, { id: "piece-123", url: "https://www.zalando.de/coat" });
      assert.equal(captured.length, 2);
      assert.equal(captured[0].event, "pin_tapped");
      assert.equal(captured[0].props.look_id, "look-123");
      assert.equal("piece_id" in captured[0].props, false);
      assert.equal("retailer_domain" in captured[0].props, false);
      assert.equal(captured[1].event, "pin_tapped");
      assert.equal(captured[1].props.piece_id, "piece-123");
      assert.equal(captured[1].props.retailer_domain, "zalando.de");
    } finally {
      runtime.resetAnalyticsForTests();
    }
  });

  it("restores code state when email delivery fails and allows an immediate retry", async () => {
    const look = await admin.createClaim(sql, {
      photo: new Uint8Array([1, 2, 3]),
      title: "Code delivery",
      pieces: [{ x: 30, y: 50, name: "Coat", url: "https://shop.example/coat" }],
      handle: `delivery${stamp}`,
      email: `delivery-${stamp}@example.com`,
      sourceUrl: "https://social.example/delivery",
    }, {
      storePhoto: async () => ({ imageSrc: "/claim/delivery.jpg", variantsJson: "" }),
    });
    const user = `claim-user-${stamp}`;
    const state = () => sql`
      select otp_hash, otp_user_id, otp_expires_at::text, otp_sent_count, otp_last_sent_at::text
      from look_claims where id = ${look.claimId}
    `;
    const initial = (await state())[0];
    const nodeEnv = process.env.NODE_ENV;
    const provider = process.env.EMAIL_PROVIDER;
    try {
      process.env.NODE_ENV = "production";
      process.env.EMAIL_PROVIDER = "console";
      await assert.rejects(claims.startClaim(sql, look.token, user), /Could not send the verification code/);
      assert.deepEqual((await state())[0], initial);
    } finally {
      if (nodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = nodeEnv;
      if (provider === undefined) delete process.env.EMAIL_PROVIDER;
      else process.env.EMAIL_PROVIDER = provider;
    }
    await assert.rejects(
      claims.startClaim(sql, look.token, user, {
        code: "111111",
        mail: async () => {
          await assert.rejects(
            claims.resendClaimCode(sql, look.token, user, { code: "444444", mail: async () => {} }),
            /Wait a minute/,
          );
          throw new Error("provider failure");
        },
      }),
      /Could not send the verification code/,
    );
    assert.deepEqual((await state())[0], initial);
    assert.equal((await sql`select id from look_claim_events where claim_id = ${look.claimId} and event = 'otp_sent'`).length, 0);

    assert.equal((await claims.startClaim(sql, look.token, user, { code: "222222", mail: async () => {} })).result, "code_sent");
    await sql`update look_claims set otp_last_sent_at = now() - interval '2 minutes' where id = ${look.claimId}`;
    const beforeResend = (await state())[0];
    await assert.rejects(
      claims.resendClaimCode(sql, look.token, user, { code: "333333", mail: async () => { throw new Error("provider failure"); } }),
      /Could not send the verification code/,
    );
    assert.deepEqual((await state())[0], beforeResend);
    assert.equal((await sql`select id from look_claim_events where claim_id = ${look.claimId} and event = 'otp_sent'`).length, 1);
    assert.equal((await claims.confirmClaim(sql, look.token, user, "222222")).result, "claimed");
  });

  it("does not undo a reissue when an earlier code delivery fails", async () => {
    const look = await admin.createClaim(sql, {
      photo: new Uint8Array([1, 2, 3]),
      title: "Reissued during delivery",
      pieces: [{ x: 30, y: 50, name: "Coat", url: "https://shop.example/coat" }],
      handle: `reissue${stamp}`,
      email: `reissue-${stamp}@example.com`,
      sourceUrl: "https://social.example/reissue",
    }, {
      storePhoto: async () => ({ imageSrc: "/claim/reissue.jpg", variantsJson: "" }),
    });
    let reissued;
    await assert.rejects(claims.startClaim(sql, look.token, `claim-user-${stamp}`, {
      code: "111111",
      mail: async () => {
        reissued = await admin.reissueClaim(sql, look.claimId);
        throw new Error("provider failure");
      },
    }), /Could not send the verification code/);
    const [row] = await sql`select otp_hash, otp_sent_count, otp_last_sent_at from look_claims where id = ${look.claimId}`;
    assert.equal(row.otp_hash, null);
    assert.equal(row.otp_sent_count, 0);
    assert.equal(row.otp_last_sent_at, null);
    assert.equal((await claims.readClaimPreview(sql, reissued.token)).status, "valid");
  });

  it("locks a claim after five wrong codes across resends", async () => {
    const look = await admin.createClaim(sql, {
      photo: new Uint8Array([1, 2, 3]),
      title: "Code attempt limit",
      pieces: [{ x: 0.3, y: 0.5, name: "Coat", url: "https://shop.example/coat" }],
      handle: `limit${stamp}`,
      email: `limit-${stamp}@example.com`,
      sourceUrl: "https://social.example/limit",
    }, {
      now: Date.now(),
      storePhoto: async () => ({ imageSrc: "/claim/limit.jpg", variantsJson: "" }),
    });
    const user = `claim-user-${stamp}`;
    const mail = async () => {};
    assert.equal((await claims.startClaim(sql, look.token, user, { code: "111111", mail })).result, "code_sent");
    for (let i = 0; i < 3; i++) {
      assert.equal((await claims.confirmClaim(sql, look.token, user, "000000")).result, "code_wrong");
    }
    await sql`update look_claims set otp_last_sent_at = now() - interval '2 minutes' where id = ${look.claimId}`;
    assert.equal((await claims.resendClaimCode(sql, look.token, user, { code: "222222", mail })).result, "code_sent");
    assert.equal((await claims.confirmClaim(sql, look.token, user, "000000")).result, "code_wrong");
    assert.equal((await claims.confirmClaim(sql, look.token, user, "000000")).result, "code_locked");
    assert.equal((await claims.confirmClaim(sql, look.token, user, "222222")).result, "code_locked");
    await sql`update look_claims set otp_last_sent_at = now() - interval '2 minutes' where id = ${look.claimId}`;
    assert.equal((await claims.resendClaimCode(sql, look.token, user, { code: "333333", mail })).result, "code_locked");
    assert.equal((await claims.startClaim(sql, look.token, user, { code: "333333", mail })).result, "code_locked");
    const rows = await sql`select otp_attempts, otp_sent_count from look_claims where id = ${look.claimId}`;
    assert.equal(rows[0].otp_attempts, 5);
    assert.equal(rows[0].otp_sent_count, 2);
  });

  it("expires the piece visitor cookie on consent withdrawal only", async () => {
    for (const [value, expected] of [["granted", false], ["denied", true]]) {
      const response = await fetch(`${base}/api/consent`, {
        method: "POST",
        headers: { origin: base, "content-type": "application/json", "x-forwarded-proto": "https" },
        body: JSON.stringify({ value, basis: "explicit" }),
      });
      assert.equal(response.status, 200);
      const cookie = response.headers.getSetCookie().find((line) => line.startsWith("lt_piece_visitor="));
      assert.equal(Boolean(cookie), expected);
      if (cookie) {
        assert.match(cookie, /^lt_piece_visitor=;/);
        assert.match(cookie, /;\s*Path=\/api\/v1\/piece-events(?:;|$)/i);
        assert.match(cookie, /;\s*Max-Age=0(?:;|$)/i);
        assert.match(cookie, /;\s*HttpOnly(?:;|$)/i);
        assert.match(cookie, /;\s*Secure(?:;|$)/i);
      }
    }
  });

  it("discloses the piece analytics cookie and retention on the privacy page", async () => {
    const response = await fetch(`${base}/privacy`);
    const html = (await response.text()).replaceAll("&#x27;", "'").replaceAll("&#39;", "'");
    assert.equal(response.status, 200);
    assert.match(html, /lt_piece_visitor/);
    assert.match(html, /Counts unique views of pinned pieces, only after you allow analytics/);
    assert.match(html, /expires after 30 days and isn't renewed/);
    assert.match(html, /scrambled version of the ID for 30 days/);
    assert.match(html, /kept for up to 25 months/);
  });

  it("cleans placeholder looks only 30 days after their link expires", async () => {
    const now = Date.now();
    const expired = await admin.createClaim(sql, {
      photo: new Uint8Array([1, 2, 3]),
      title: "Expired claim",
      pieces: [{ x: 0.3, y: 0.5, name: "Coat", url: "https://shop.example/coat" }],
      handle: `expired${stamp}`,
      email: `expired-${stamp}@example.com`,
      sourceUrl: "https://social.example/expired",
    }, {
      now: now - 46 * 24 * 60 * 60 * 1000,
      storePhoto: async () => ({ imageSrc: "/claim/expired.jpg", variantsJson: "" }),
    });
    const revoked = await admin.createClaim(sql, {
      photo: new Uint8Array([1, 2, 3]),
      title: "Revoked claim",
      pieces: [{ x: 0.3, y: 0.5, name: "Coat", url: "https://shop.example/coat" }],
      handle: `revoked${stamp}`,
      email: `revoked-${stamp}@example.com`,
      sourceUrl: "https://social.example/revoked",
    }, {
      now: now - 46 * 24 * 60 * 60 * 1000,
      storePhoto: async () => ({ imageSrc: "/claim/revoked.jpg", variantsJson: "" }),
    });
    await sql`
      update look_claims set expires_at = ${new Date(now + 10 * 24 * 60 * 60 * 1000).toISOString()},
        revoked_at = ${new Date(now - 31 * 24 * 60 * 60 * 1000).toISOString()}
      where id = ${revoked.claimId}
    `;

    const dryRun = await admin.cleanupClaims(sql, { apply: false, deletePhotos: async () => assert.fail("dry run deleted a photo") });
    assert.ok(dryRun.looks.some((look) => look.claimId === expired.claimId));
    assert.equal(dryRun.looks.some((look) => look.claimId === revoked.claimId), false);
    const applied = await admin.cleanupClaims(sql, { apply: true, deletePhotos: async () => undefined });
    assert.ok(applied.looks.some((look) => look.claimId === expired.claimId));
    const remaining = await sql`select id from looks where id = ${expired.lookId}`;
    assert.equal(remaining.length, 0);
  });
});
