import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  PRIVACY_PLACEHOLDER_TOKENS,
  PRIVACY_RETENTION_HIDDEN,
  PRIVACY_VISITOR_COOKIE_RETENTION,
  privacyLegalCopy,
  privacyLegalPlainText,
} from "./privacy-copy.ts";

const BRACKETED = /\[[^\]]+\]/g;

describe("privacy placeholders", () => {
  it("hides every bracketed placeholder when the flag is on", () => {
    const text = privacyLegalPlainText({ hidden: true, impressumOn: false });
    assert.equal(text.match(BRACKETED), null);
    for (const token of PRIVACY_PLACEHOLDER_TOKENS) {
      assert.equal(text.includes(token), false, token);
    }
    const copy = privacyLegalCopy({ hidden: true, impressumOn: false });
    assert.equal(copy.showLastUpdated, false);
    assert.equal(copy.legalName, "Looktag");
    assert.equal(copy.showPostalAddress, false);
    assert.equal(copy.processorWhere, "");
    assert.equal(copy.retentionSuffix, "");
    assert.equal(copy.backups, PRIVACY_RETENTION_HIDDEN);
    assert.equal(copy.emails, PRIVACY_RETENTION_HIDDEN);
    assert.equal(copy.childrenAge, false);
    assert.equal(copy.minimumAge, "Looktag isn't meant for children.");
    assert.equal(copy.showImpressumNote, false);
    assert.match(text, /25 months/);
    assert.equal(text.includes(PRIVACY_VISITOR_COOKIE_RETENTION), true);
  });

  it("keeps the original placeholder copy when the flag is off", () => {
    const text = privacyLegalPlainText({ hidden: false, impressumOn: false });
    const matches = text.match(BRACKETED) ?? [];
    assert.equal(matches.length, 13);
    for (const token of PRIVACY_PLACEHOLDER_TOKENS) {
      assert.equal(text.includes(token), true, token);
    }
    const copy = privacyLegalCopy({ hidden: false, impressumOn: false });
    assert.equal(copy.showLastUpdated, true);
    assert.equal(copy.legalName, "[LEGAL NAME]");
    assert.equal(copy.showPostalAddress, true);
    assert.equal(copy.processorWhere, "[verify]");
    assert.equal(copy.retentionSuffix, "[RETENTION]");
    assert.equal(copy.childrenAge, true);
    assert.equal(copy.minimumAge, "[MINIMUM AGE]");
    assert.equal(copy.showImpressumNote, true);
    assert.match(text, /Last updated/);
    assert.match(text, /The Impressum has our full legal details/);
    assert.equal(text.includes(PRIVACY_VISITOR_COOKIE_RETENTION), true);
  });
});
