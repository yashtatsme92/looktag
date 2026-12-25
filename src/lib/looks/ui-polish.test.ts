import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

describe("live UI polish", () => {
  it("keeps house paper text and the phone footer readable", () => {
    const css = readFileSync("src/styles.css", "utf8");
    assert.match(css, /\.house-session\s*\{[^}]*background:\s*#f4f4f4;[^}]*color:\s*#111111;/s);
    assert.match(css, /\.native-main-flush:has\(\.house-session\)\s*\{[^}]*background:\s*#f4f4f4;[^}]*color:\s*#111111;/s);
    assert.match(
      css,
      /html\[data-chrome="phone"\] \.native-main-flush:has\(\.house-session\) > \.site-footer\s*\{[^}]*background:\s*#f4f4f4;[^}]*color:\s*#111111;/s,
    );
  });

  it("keeps the creator-not-found Browse looks CTA inline", () => {
    const css = readFileSync("src/styles.css", "utf8");
    const route = readFileSync("src/routes/$username.tsx", "utf8");
    assert.match(css, /\.house-primary,\s*\.house-ghost,\s*\.house-exit\s*\{[^}]*border-radius:\s*12px;/s);
    assert.match(css, /\.house-primary\s*\{[^}]*width:\s*100%;[^}]*height:\s*44px;/s);
    assert.match(css, /\.house-primary-inline\s*\{\s*width:\s*auto;\s*padding-inline:\s*1\.5rem;\s*\}/);
    assert.match(route, /className="house-primary house-primary-inline mt-6"/);
  });

  it("never undercounts published looks in the creator header", () => {
    const route = readFileSync("src/routes/$username.tsx", "utf8");
    assert.match(route, /Math\.max\(creator\.lookCount \?\? 0, looks\.length\)/);
    assert.match(route, /Looks ·/);
    assert.doesNotMatch(route, /ProfileStats|follower/);
  });

  it("keeps the phone You privacy link off the tab bar", () => {
    const css = readFileSync("src/components/consent/consent.css", "utf8");
    assert.match(css, /html\[data-chrome="phone"\] \.you-privacy\s*\{\s*display:\s*block;\s*padding-bottom:\s*16px;\s*\}/);
  });
});
