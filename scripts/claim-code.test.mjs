import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

let vite;
let sendClaimCode;

before(async () => {
  vite = await createServer({
    configFile: false,
    resolve: { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } },
    server: { middlewareMode: true, watch: null, hmr: false },
    appType: "custom",
    logLevel: "silent",
  });
  ({ sendClaimCode } = await vite.ssrLoadModule("/src/server/services/claims.ts"));
});

after(async () => {
  await vite?.close();
});

it("does not consume a code send when the mailer throws", async () => {
  const state = { otp_sent_count: 0, otp_last_sent_at: null, otp_hash: null };
  const sql = async (strings, ...values) => {
    const query = strings.join("?");
    if (query.includes("with previous as")) {
      state.otp_sent_count += 1;
      state.otp_hash = values[5];
      state.otp_last_sent_at = "2026-01-01 00:00:00+00";
      return [{
        otp_hash: null,
        otp_user_id: null,
        otp_expires_at: null,
        otp_last_sent_at: null,
        reserved_at: state.otp_last_sent_at,
      }];
    }
    if (query.includes("otp_sent_count = otp_sent_count - 1")) {
      assert.equal(values[6], state.otp_hash);
      state.otp_sent_count -= 1;
      state.otp_hash = values[0];
      state.otp_last_sent_at = values[3];
      return [];
    }
    assert.fail("Unexpected SQL after failed delivery");
  };
  await assert.rejects(
    sendClaimCode(sql, { id: "claim", token_hash: "hash", target_email: "creator@example.com" }, "user", {
      code: "123456",
      mail: async () => { throw new Error("mail failed"); },
    }),
    /Could not send the verification code/,
  );
  assert.deepEqual(state, { otp_sent_count: 0, otp_last_sent_at: null, otp_hash: null });
});

it("reports a delivered code even if recording the audit event fails", async () => {
  const sql = async (strings) => {
    if (strings.join("?").includes("with previous as")) {
      return [{ otp_hash: null, otp_user_id: null, otp_expires_at: null, otp_last_sent_at: null, reserved_at: "2026-01-01 00:00:00+00" }];
    }
    throw new Error("audit failed");
  };
  const originalError = console.error;
  console.error = () => {};
  try {
    const result = await sendClaimCode(
      sql,
      { id: "claim", token_hash: "hash", target_email: "creator@example.com" },
      "user",
      { code: "123456", mail: async () => {} },
    );
    assert.ok(result.maskedEmail);
  } finally {
    console.error = originalError;
  }
});
