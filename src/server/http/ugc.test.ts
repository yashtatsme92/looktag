import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  handleCreateBlock,
  handleCreateReport,
  handleListAdminReports,
  handlePatchAdminReport,
} from "./ugc.ts";

const member = { id: "user-a", email: "a@example.com", emailVerified: true };
const admin = { id: "admin-1", email: "hello@thelooktag.com", emailVerified: true };

describe("ugc http auth and validation", () => {
  it("requires a signed-in user to report", async () => {
    const response = await handleCreateReport(
      new Request("https://thelooktag.com/api/v1/reports", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ target_type: "look", target_id: "look-b", reason: "spam" }),
      }),
      { readUser: async () => null },
    );
    assert.equal(response.status, 401);
  });

  it("rejects a self-block", async () => {
    const response = await handleCreateBlock(
      new Request("https://thelooktag.com/api/v1/blocks", {
        method: "POST",
        headers: { "content-type": "application/json", "sec-fetch-site": "same-origin" },
        body: JSON.stringify({ user_id: "user-a" }),
      }),
      {
        readUser: async () => member,
        sql: (async () => []) as never,
      },
    );
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: "Cannot block yourself" });
  });

  it("returns 401 for anonymous admin queue reads and 403 for members", async () => {
    const anonymous = await handleListAdminReports(
      new Request("https://thelooktag.com/api/v1/admin/reports", { method: "GET" }),
      { readUser: async () => null, isAdmin: async () => false },
    );
    assert.equal(anonymous.status, 401);

    const forbidden = await handleListAdminReports(
      new Request("https://thelooktag.com/api/v1/admin/reports", {
        method: "GET",
        headers: { "sec-fetch-site": "same-origin" },
      }),
      { readUser: async () => member, isAdmin: async () => false },
    );
    assert.equal(forbidden.status, 403);

    const patch = await handlePatchAdminReport(
      new Request("https://thelooktag.com/api/v1/admin/reports/rep-1", {
        method: "PATCH",
        headers: { "content-type": "application/json", "sec-fetch-site": "same-origin" },
        body: JSON.stringify({ status: "resolved" }),
      }),
      "rep-1",
      { readUser: async () => member, isAdmin: async () => false },
    );
    assert.equal(patch.status, 403);
  });

  it("lets an admin read the queue", async () => {
    const sql = (async () => []) as never;
    (sql as { query: () => Promise<unknown[]> }).query = async () => [];
    const response = await handleListAdminReports(
      new Request("https://thelooktag.com/api/v1/admin/reports?status=open", {
        method: "GET",
        headers: { "sec-fetch-site": "same-origin" },
      }),
      { readUser: async () => admin, isAdmin: async () => true, sql },
    );
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { reports: [] });
  });
});
