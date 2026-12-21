import { dbSource, getPgPool, getPglite, getSql } from "@/lib/db";
import type { Sql } from "@/lib/providers/db/types";
import { deleteUserAccount, listAccountPhotos } from "./delete-account";

type Run = <T>(text: string, values: unknown[]) => Promise<T[]>;

function sqlFor(run: Run): Sql {
  const sql = (async <T>(strings: TemplateStringsArray, ...values: unknown[]): Promise<T[]> => {
    let text = strings[0] ?? "";
    for (let i = 0; i < values.length; i++) text += `$${i + 1}${strings[i + 1] ?? ""}`;
    return run<T>(text, values);
  }) as Sql;
  sql.query = <T>(text: string, values: unknown[] = []) => run<T>(text, values);
  return sql;
}

async function withTransaction<T>(work: (sql: Sql) => Promise<T>): Promise<T> {
  if (dbSource === "pglite") {
    const pg = await getPglite();
    return pg.transaction(async (tx) =>
      work(sqlFor(async <R>(text: string, values: unknown[]) => (await tx.query<R>(text, values)).rows)),
    );
  }
  const client = await getPgPool().connect();
  try {
    await client.query("begin");
    const result = await work(
      sqlFor(async <R>(text: string, values: unknown[]) => (await client.query(text, values)).rows as R[]),
    );
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

async function deleteStoredPhotos(userId: string): Promise<void> {
  const sql = await getSql();
  const photos = await listAccountPhotos(sql, userId);
  if (!photos.some((row) => row.image_variants_json)) return;
  const { deleteStoredLookImages } = await import("@/lib/looks/photo-store.server");
  const { parseStoredLookImages } = await import("@/lib/looks/image-variants");
  for (const row of photos) {
    await deleteStoredLookImages(parseStoredLookImages(row.image_variants_json));
  }
}

/** Permanently delete the signed-in user. Photos go first; rows go in one transaction. */
export async function deleteSignedInAccount(user: { id: string; email: string | null }): Promise<void> {
  await deleteStoredPhotos(user.id);
  await withTransaction((sql) => deleteUserAccount(sql, user.id, user.email));
}
