import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AI_CRAWLER_AGENTS, robotsTxt } from "./robots.ts";

describe("robotsTxt", () => {
  it("keeps the default rules and repeats them for each AI crawler", () => {
    const body = robotsTxt("https://looktag.example");
    assert.match(body, /^User-agent: \*\nAllow: \/\nAllow: \/looks\/\nAllow: \/houses\/\nDisallow: \/admin\nDisallow: \/create\nDisallow: \/login\nDisallow: \/api\n/);
    for (const agent of AI_CRAWLER_AGENTS) {
      assert.match(body, new RegExp(`User-agent: ${agent}\\nAllow: /\\nAllow: /looks/\\nAllow: /houses/\\nDisallow: /admin\\nDisallow: /create\\nDisallow: /login\\nDisallow: /api\\n`));
    }
    assert.match(body, /Sitemap: https:\/\/looktag\.example\/sitemap\.xml\n$/);
  });
});
