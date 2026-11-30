import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { emailSender, resolveEmailProvider } from "./index.ts";
import { EMAIL_FROM_DEFAULT, RESEND_EMAILS_URL } from "./resend.ts";

describe("resend email", () => {
  it("stays on console unless resend is named", () => {
    assert.equal(resolveEmailProvider({}), "console");
    assert.equal(resolveEmailProvider({ EMAIL_PROVIDER: "resend", NODE_ENV: "test" }), "resend");
    assert.throws(
      () => resolveEmailProvider({ EMAIL_PROVIDER: "resend", NODE_ENV: "production" }),
      /EMAIL_PROVIDER=resend requires RESEND_API_KEY/,
    );
    assert.equal(
      resolveEmailProvider({ EMAIL_PROVIDER: "resend", NODE_ENV: "production", RESEND_API_KEY: "re_test_key" }),
      "resend",
    );
  });

  it("posts to Resend and throws on an API error", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const original = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(input), init: init ?? {} });
      return new Response(JSON.stringify({ id: "email_123" }), { status: 200 });
    }) as typeof fetch;
    try {
      await emailSender({
        EMAIL_PROVIDER: "resend",
        RESEND_API_KEY: "re_test_key",
        NODE_ENV: "test",
      }).send({
        to: "feedback@thelooktag.com",
        subject: "Hi",
        text: "Hello",
        replyTo: "guest@example.com",
      });
      const call = calls[0];
      assert.equal(calls.length, 1);
      assert.equal(call?.url, RESEND_EMAILS_URL);
      const headers = new Headers(call?.init.headers);
      assert.equal(headers.get("authorization"), "Bearer re_test_key");
      assert.deepEqual(JSON.parse(String(call?.init.body)), {
        from: EMAIL_FROM_DEFAULT,
        to: ["feedback@thelooktag.com"],
        subject: "Hi",
        text: "Hello",
        reply_to: "guest@example.com",
      });

      globalThis.fetch = (async () => new Response("nope", { status: 422 })) as typeof fetch;
      await assert.rejects(
        () =>
          emailSender({
            EMAIL_PROVIDER: "resend",
            RESEND_API_KEY: "re_test_key",
            EMAIL_FROM: "Looktag <feedback@thelooktag.com>",
            NODE_ENV: "test",
          }).send({
            to: "feedback@thelooktag.com",
            subject: "Hi",
            text: "Hello",
          }),
        /Resend send failed \(422\)/,
      );
    } finally {
      globalThis.fetch = original;
    }
  });
});
