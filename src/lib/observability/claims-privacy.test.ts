import assert from "node:assert/strict";
import { it } from "node:test";
import { privateClaimsTelemetry } from "./claims-privacy.ts";

it("keeps claim links and private pages out of client telemetry", () => {
  assert.equal(privateClaimsTelemetry("/preview/secret"), true);
  assert.equal(privateClaimsTelemetry("/admin/claims"), true);
  assert.equal(privateClaimsTelemetry("/login", "Failed to load /preview/secret"), true);
  assert.equal(privateClaimsTelemetry("/login", "Failed to load %2Fpreview%2Fsecret"), true);
  assert.equal(privateClaimsTelemetry("/looks/example"), false);
});
