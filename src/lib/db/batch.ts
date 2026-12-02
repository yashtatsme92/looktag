import type { Sql } from "@/lib/providers/db/types.ts";

const CHUNK_ROWS = 500;

export function uniqueBy<T>(rows: readonly T[], key: (row: T) => string): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const row of rows) {
    const id = key(row);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(row);
  }
  return out;
}

function placeholder(index: number, cast?: string): string {
  return cast ? `$${index}::${cast}` : `$${index}`;
}

/** Multi-row insert. Callers must not repeat a conflict key inside one chunk. */
export async function insertValues(
  sql: Sql,
  table: string,
  columns: readonly string[],
  rows: readonly (readonly unknown[])[],
  conflict: string,
  casts?: readonly (string | undefined)[],
): Promise<void> {
  if (rows.length === 0) return;
  const width = columns.length;
  for (let start = 0; start < rows.length; start += CHUNK_ROWS) {
    const slice = rows.slice(start, start + CHUNK_ROWS);
    const params: unknown[] = [];
    const tuples = slice.map((row) => {
      const cells = row.map((value, column) => {
        params.push(value);
        return placeholder(params.length, casts?.[column]);
      });
      if (cells.length !== width) throw new Error(`insertValues width mismatch for ${table}`);
      return `(${cells.join(", ")})`;
    });
    await sql.query(
      `insert into ${table} (${columns.join(", ")}) values ${tuples.join(", ")} ${conflict}`,
      params,
    );
  }
}

/**
 * `update table set valueColumn = pair.value where keyColumn = pair.key`.
 * `andSql` placeholders are renumbered after the pair parameters.
 */
export async function updatePairs(
  sql: Sql,
  table: string,
  keyColumn: string,
  valueColumn: string,
  pairs: readonly (readonly [unknown, unknown])[],
  options?: { valueCast?: string; andSql?: string; andParams?: unknown[] },
): Promise<void> {
  const rows = uniqueBy(pairs, (pair) => String(pair[0]));
  if (rows.length === 0) return;
  const params: unknown[] = [];
  const valueCast = options?.valueCast ?? "text";
  const tuples = rows.map(([key, value]) => {
    params.push(key, value);
    return `(${placeholder(params.length - 1, "text")}, ${placeholder(params.length, valueCast)})`;
  });
  let extra = "";
  if (options?.andSql) {
    extra = ` and (${options.andSql.replace(/\$(\d+)/g, (_, digit: string) => `$${params.length + Number(digit)}`)})`;
    params.push(...(options.andParams ?? []));
  }
  await sql.query(
    `update ${table} as t
     set ${valueColumn} = v.value
     from (values ${tuples.join(", ")}) as v(key, value)
     where t.${keyColumn} = v.key${extra}`,
    params,
  );
}
