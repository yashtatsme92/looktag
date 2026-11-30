import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";
import { allowProps } from "../analytics/allowlist.ts";
import {
  countUrls,
  escapePlain,
  feedbackBody,
  feedbackMailEnabled,
  feedbackRecipient,
  feedbackSubject,
  parseFeedback,
} from "./message.ts";

const NOW = Date.parse("2026-06-01T12:00:00.000Z");

function raw(overrides: Record<string, unknown> = {}) {
  return {
    type: "idea",
    message: "A calmer way to save a look for later.",
    surface: "desktop",
    openedAt: NOW - 4000,
    pageUrl: "/login",
    viewport: "1280x800",
    locale: "en-GB",
    ...overrides,
  };
}

describe("feedback message", () => {
  it("escapes plain text and never builds html", () => {
    const lt = "&" + "lt;";
    const gt = "&" + "gt;";
    const amp = "&" + "amp;";
    assert.equal(
      escapePlain(`<script>alert("x")</script> & more`),
      `${lt}script${gt}alert("x")${lt}/script${gt} ${amp} more`,
    );
    const body = feedbackBody({
      type: "problem",
      message: "<b>hi</b>",
      pageUrl: "/looks/seed",
      version: "2.5.62",
      commit: "abc",
      surface: "phone",
      userAgent: "Safari",
      viewport: "390x844",
      locale: "en-GB",
      utc: "2026-06-01T12:00:00.000Z",
      berlin: "01/06/2026, 14:00:00 CEST",
      userId: null,
      username: null,
      replyEmail: "guest@example.com",
    });
    assert.match(body, /Message: /);
    assert.equal(body.includes(`${lt}b${gt}hi${lt}/b${gt}`), true);
    assert.equal(body.includes("<b>"), false);
    assert.match(body, /From: guest/);
    assert.match(body, /Reply email: guest@example.com/);
    assert.match(body, /Surface: phone/);
    assert.match(body, /Version: 2.5.62/);
  });

  it("builds the subject from the type and the first 60 characters", () => {
    const message = "hello   world ".repeat(10);
    assert.equal(
      feedbackSubject("idea", message),
      `[Looktag feedback] Idea: ${message.replace(/\s+/g, " ").trim().slice(0, 60)}`,
    );
  });

  it("counts up to 3 urls and rejects a fourth", () => {
    const three = "See https://a.example http://b.example and www.c.example please.";
    assert.equal(countUrls(three), 3);
    assert.equal(parseFeedback(raw({ message: three }), NOW).kind, "ok");
    const four = `${three} www.d.example`;
    assert.equal(countUrls(four), 4);
    assert.equal(parseFeedback(raw({ message: four }), NOW).kind, "invalid");
  });

  it("rejects messages outside 10 to 2000 characters", () => {
    assert.equal(parseFeedback(raw({ message: "too short" }), NOW).kind, "invalid");
    assert.equal(parseFeedback(raw({ message: "a".repeat(10) }), NOW).kind, "ok");
    assert.equal(parseFeedback(raw({ message: "a".repeat(2000) }), NOW).kind, "ok");
    assert.equal(parseFeedback(raw({ message: "a".repeat(2001) }), NOW).kind, "invalid");
  });

  it("ignores a filled honeypot and a form opened under 3 seconds ago", () => {
    assert.equal(parseFeedback(raw({ company: "acme" }), NOW).kind, "ignore");
    assert.equal(parseFeedback(raw({ openedAt: NOW - 2999 }), NOW).kind, "ignore");
    assert.equal(parseFeedback(raw({ openedAt: NOW + 120_000 }), NOW).kind, "ignore");
    assert.equal(parseFeedback(raw({ openedAt: NOW - 3000 }), NOW).kind, "ok");
  });

  it("keeps a guest reply email and drops a bad one", () => {
    const ok = parseFeedback(raw({ replyEmail: "  guest@example.com " }), NOW);
    assert.equal(ok.kind, "ok");
    if (ok.kind === "ok") assert.equal(ok.replyEmail, "guest@example.com");
    assert.equal(parseFeedback(raw({ replyEmail: "not-an-email" }), NOW).kind, "invalid");
  });

  it("uses FEEDBACK_TO and treats only off as mail disabled", () => {
    assert.equal(feedbackRecipient({}), "feedback@thelooktag.com");
    assert.equal(feedbackRecipient({ FEEDBACK_TO: "team@thelooktag.com" }), "team@thelooktag.com");
    assert.equal(feedbackRecipient({ FEEDBACK_TO: "nope" }), "feedback@thelooktag.com");
    assert.equal(feedbackMailEnabled({}), true);
    assert.equal(feedbackMailEnabled({ FEEDBACK_EMAIL: "off" }), false);
  });

  it("analytics keeps type and source and drops the message", () => {
    assert.deepEqual(
      allowProps({ type: "problem", source: "footer", message: "Please add dark mode soon" }),
      { type: "problem", source: "footer" },
    );
    assert.deepEqual(allowProps({ type: "essay", source: "banner" }), {});
  });

  it("checks same-origin on the feedback route and stores no ip column", async () => {
    const route = await readFile(new URL("../../routes/api/v1/feedback.ts", import.meta.url), "utf8");
    const migration = await readFile(new URL("../../../migrations/0019_feedback.sql", import.meta.url), "utf8");
    const table = migration.slice(migration.toLowerCase().indexOf("create table"));
    assert.match(route, /isSameSiteAllowed/);
    assert.equal(/cookie/i.test(route), false);
    assert.equal(/ip_address/i.test(table), false);
    assert.equal(/cookie/i.test(table), false);
  });
});
