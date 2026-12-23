import { before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { openMemoryPglite, type EmbeddedDb } from "../providers/db/pglite.ts";
import { pendingMigrations } from "../../../scripts/migration-plan.mjs";
import type { Sql } from "../providers/db/types.ts";
import {
  applyHouseForOwner,
  readOwnedHouseApplication,
  setHouseApplicationStatus,
  updateOwnedHouseApplication,
} from "./house-application.ts";

function toSql(pg: EmbeddedDb): Sql {
  const sql = (async <T = Record<string, unknown>>(strings: TemplateStringsArray, ...values: unknown[]) => {
    let text = strings[0] ?? "";
    for (let index = 0; index < values.length; index += 1) {
      text += `$${index + 1}${strings[index + 1] ?? ""}`;
    }
    const result = await pg.query<T>(text, values);
    return result.rows;
  }) as Sql;
  sql.query = async <T = Record<string, unknown>>(text: string, params: unknown[] = []) => {
    const result = await pg.query<T>(text, params);
    return result.rows;
  };
  return sql;
}

async function openDb(): Promise<Sql> {
  const pg = await openMemoryPglite({ 20: (value: string) => Number(value) });
  await pg.waitReady;
  const dir = path.join(process.cwd(), "migrations");
  const names = (await readdir(dir)).filter((name) => name.endsWith(".sql"));
  const files = new Map<string, string>();
  for (const name of names) files.set(name, await readFile(path.join(dir, name), "utf8"));
  for (const file of pendingMigrations([...files.keys()], [])) {
    const source = files.get(file.name);
    if (source) await pg.exec(source);
  }
  return toSql(pg);
}

async function ownedCount(sql: Sql, userId: string) {
  const rows = await sql<{ n: number }>`
    select count(*)::int as n from fashion_labels where owner_user_id = ${userId}
  `;
  return Number(rows[0]?.n ?? 0);
}

describe("house application decline and resubmit", () => {
  let sql: Sql;

  before(async () => {
    sql = await openDb();
  });

  it("requires a decline reason, resubmits the same row, then approves with no duplicates", async () => {
    const userId = "owner-decline-1";
    const applied = await applyHouseForOwner(sql, userId, {
      name: "North House",
      city: "Oslo",
      bio: "Wool coats.",
      moods: [],
    });
    assert.ok(applied);
    assert.equal(applied.status, "pending");
    const houseId = applied.id;

    await assert.rejects(
      () => setHouseApplicationStatus(sql, { id: houseId, status: "rejected", reason: "   " }),
      /Give a reason for declining/,
    );
    const stillPending = await readOwnedHouseApplication(sql, userId);
    assert.equal(stillPending?.status, "pending");
    assert.equal(stillPending?.declineReason ?? "", "");

    const declined = await setHouseApplicationStatus(sql, {
      id: houseId,
      status: "rejected",
      reason: "Add the city and a clearer about line.",
    });
    assert.equal(declined?.id, houseId);
    assert.equal(declined?.status, "rejected");
    assert.equal(declined?.declineReason, "Add the city and a clearer about line.");

    const ownerView = await readOwnedHouseApplication(sql, userId);
    assert.equal(ownerView?.declineReason, "Add the city and a clearer about line.");

    const resubmitted = await updateOwnedHouseApplication(sql, userId, {
      name: "North House",
      city: "Bergen",
      bio: "Wool coats from Bergen.",
      moods: [],
    });
    assert.equal(resubmitted?.id, houseId);
    assert.equal(resubmitted?.status, "pending");
    assert.equal(resubmitted?.city, "Bergen");
    assert.equal(resubmitted?.bio, "Wool coats from Bergen.");
    assert.equal(resubmitted?.declineReason ?? "", "");
    assert.equal(await ownedCount(sql, userId), 1);

    const appliedAgain = await applyHouseForOwner(sql, userId, {
      name: "Other Name",
      city: "Paris",
      bio: "Should not insert.",
      moods: [],
    });
    assert.equal(appliedAgain?.id, houseId);
    assert.equal(appliedAgain?.status, "pending");
    assert.equal(appliedAgain?.name, "North House");
    assert.equal(await ownedCount(sql, userId), 1);

    const approved = await setHouseApplicationStatus(sql, { id: houseId, status: "approved" });
    assert.equal(approved?.id, houseId);
    assert.equal(approved?.status, "approved");
    assert.equal(await ownedCount(sql, userId), 1);

    const total = await sql<{ n: number }>`
      select count(*)::int as n from fashion_labels where id = ${houseId}
    `;
    assert.equal(Number(total[0]?.n ?? 0), 1);
  });

  it("lets a declined applicant apply again on the same record", async () => {
    const userId = "owner-decline-2";
    const applied = await applyHouseForOwner(sql, userId, {
      name: "South House",
      city: "Lyon",
      bio: "Linen.",
      moods: [],
    });
    assert.ok(applied);
    await setHouseApplicationStatus(sql, {
      id: applied.id,
      status: "rejected",
      reason: "Name the city more clearly.",
    });
    const again = await applyHouseForOwner(sql, userId, {
      name: "South House Studio",
      city: "Lyon",
      bio: "Washed linen.",
      moods: [],
    });
    assert.equal(again?.id, applied.id);
    assert.equal(again?.status, "pending");
    assert.equal(again?.name, "South House Studio");
    assert.equal(again?.declineReason ?? "", "");
    assert.equal(await ownedCount(sql, userId), 1);
  });
});
