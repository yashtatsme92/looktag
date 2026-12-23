import { strict as assert } from "node:assert";
import { test } from "node:test";
import { postAuthPath, safeNext } from "../../lib/login-next.ts";

test("sign-in returns to the original canonical profile including search", () => {
  const profile = "/jane.doe?source=feed";
  assert.equal(safeNext(profile), profile);
  assert.equal(postAuthPath(profile, "/login"), profile);
  assert.equal(safeNext("/@jane.doe?source=feed"), "/@jane.doe?source=feed");
  assert.equal(safeNext("//example.com/@jane"), undefined);
});
