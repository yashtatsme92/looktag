import { strict as assert } from "node:assert";
import { test } from "node:test";
import { confirmUsername, prepareUsername } from "./username-picker-flow.ts";

test("first action creates a profile before checking the prompt", async () => {
  const calls: string[] = [];
  const result = await prepareUsername("Jane", {
    load: async () => { calls.push("load"); return calls.length === 1 ? null : { handle: "jane" }; },
    ensure: async (name) => { calls.push(`ensure:${name}`); },
    prompt: async () => { calls.push("prompt"); return { needed: true, username: "jane" }; },
  });
  assert.deepEqual(calls, ["load", "ensure:Jane", "load", "prompt"]);
  assert.equal(result.needed, true);
});

test("skip retains the default and dismisses the shared prompt", async () => {
  const calls: string[] = [];
  const result = await confirmUsername({ handle: "jane" }, "other", true, true, {
    check: async () => { calls.push("check"); return { available: true, username: "other", error: null }; },
    save: async () => { calls.push("save"); return { handle: "other" }; },
    dismiss: async () => { calls.push("dismiss"); },
  });
  assert.equal(result, "jane");
  assert.deepEqual(calls, ["dismiss"]);
});

test("confirmation rechecks and saves before dismissing, failures never dismiss", async () => {
  const calls: string[] = [];
  const api = {
    check: async () => { calls.push("check"); return { available: true, username: "jane.doe", error: null }; },
    save: async (_account: { handle: string }, value: string) => { calls.push("save"); return { handle: value }; },
    dismiss: async () => { calls.push("dismiss"); },
  };
  assert.equal(await confirmUsername({ handle: "jane" }, "Jane.Doe", false, true, api), "jane.doe");
  assert.deepEqual(calls, ["check", "save", "dismiss"]);
  calls.length = 0;
  await assert.rejects(confirmUsername({ handle: "jane" }, "taken", false, true, {
    ...api, check: async () => ({ available: false, username: "taken", error: "That one's taken." }),
  }), /taken/);
  assert.deepEqual(calls, []);
});
