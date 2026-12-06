import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
  AI_REFERRAL_STORAGE_KEY,
  matchAiSource,
  readAiReferral,
  rememberAiReferral,
} from "./ai-referrer.ts";
import { bindAnalytics, captureAiReferral, resetAnalyticsForTests } from "./runtime.ts";

function memory() {
  const data = new Map<string, string>();
  return {
    getItem(key: string) {
      return data.has(key) ? data.get(key)! : null;
    },
    setItem(key: string, value: string) {
      data.set(key, value);
    },
  };
}

describe("matchAiSource", () => {
  it("matches listed AI hosts from the referrer or utm_source", () => {
    assert.equal(matchAiSource("https://chatgpt.com/c/abc", ""), "chatgpt.com");
    assert.equal(matchAiSource("https://chat.openai.com/chat", ""), "chat.openai.com");
    assert.equal(matchAiSource("https://www.perplexity.ai/search", ""), "perplexity.ai");
    assert.equal(matchAiSource("", "claude.ai"), "claude.ai");
    assert.equal(matchAiSource("https://gemini.google.com/app", ""), "gemini.google.com");
    assert.equal(matchAiSource("https://copilot.microsoft.com/", ""), "copilot.microsoft.com");
    assert.equal(matchAiSource("https://you.com/search?q=coat", ""), "you.com");
  });

  it("does not match lookalike hosts or ordinary search", () => {
    assert.equal(matchAiSource("https://notyou.com/looks", ""), null);
    assert.equal(matchAiSource("https://www.google.com/search?q=looktag", ""), null);
    assert.equal(matchAiSource("", "chatgpt"), null);
    assert.equal(matchAiSource("", ""), null);
  });
});

describe("rememberAiReferral", () => {
  afterEach(() => {
    resetAnalyticsForTests();
  });

  it("stores one landing per session and captures it once the client is bound", () => {
    const storage = memory();
    const first = rememberAiReferral({
      referrer: "https://claude.ai/chat",
      utmSource: "",
      pathname: "/looks/seed-sunday-coat",
      storage,
    });
    assert.deepEqual(first, { source: "claude.ai", landing_path: "/looks/seed-sunday-coat", sent: false });
    const again = rememberAiReferral({
      referrer: "https://chatgpt.com/",
      utmSource: "",
      pathname: "/houses",
      storage,
    });
    assert.equal(again, null);
    assert.equal(readAiReferral(storage)?.landing_path, "/looks/seed-sunday-coat");

    const captured: Array<{ event: string; props?: Record<string, unknown> }> = [];
    const registered: Array<Record<string, string>> = [];
    assert.equal(captureAiReferral(storage), false);
    bindAnalytics({
      init() {},
      capture(event, props) {
        captured.push({ event, props });
      },
      identify() {},
      reset() {},
      register(props) {
        registered.push(props);
      },
    });
    assert.equal(captureAiReferral(storage), true);
    assert.equal(captureAiReferral(storage), false);
    assert.deepEqual(registered, [{ ai_source: "claude.ai" }]);
    assert.equal(captured.length, 1);
    assert.equal(captured[0]?.event, "ai_referral");
    assert.equal(captured[0]?.props?.source, "claude.ai");
    assert.equal(captured[0]?.props?.landing_path, "/looks/seed-sunday-coat");
    const stored = JSON.parse(storage.getItem(AI_REFERRAL_STORAGE_KEY) ?? "{}") as { sent?: boolean };
    assert.equal(stored.sent, true);
  });
});
