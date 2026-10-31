import type { Db } from "~/platform/db";
import type { createEncryption } from "~/platform/encryption";
import { and, asc, eq, getTableColumns, gt, is, sql } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";

type Encryption = ReturnType<typeof createEncryption>;

const CIPHERTEXT = /^(v\d+):[A-Za-z0-9+/=]+:[A-Za-z0-9+/=]+:[A-Za-z0-9+/=]*$/;
const BATCH = 200;

// A value counts as ciphertext only when it decrypts. AES-GCM fails on anything else,
// so plain text that looks similar is never changed.
function reencryptValue(
  value: unknown,
  encryption: Encryption,
  retired: Set<string>,
): { value: unknown; changed: boolean } {
  if (typeof value === "string") {
    const version = CIPHERTEXT.exec(value)?.[1];
    if (!version || !retired.has(version)) return { value, changed: false };
    try {
      return {
        value: encryption.encrypt(encryption.decrypt(value)),
        changed: true,
      };
    } catch {
      return { value, changed: false };
    }
  }
  if (Array.isArray(value)) {
    let changed = false;
    const next = value.map((item) => {
      const result = reencryptValue(item, encryption, retired);
      changed ||= result.changed;
      return result.value;
    });
    return { value: next, changed };
  }
  if (value !== null && typeof value === "object") {
    let changed = false;
    const next: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      const result = reencryptValue(item, encryption, retired);
      changed ||= result.changed;
      next[key] = result.value;
    }
    return { value: next, changed };
  }
  return { value, changed: false };
}

// Re-encrypts every value that a retired key version encrypted, with the current key.
// It scans the text and jsonb columns of all tables, so new secret columns need no registration.
// Each update matches the old value, so a value that changed meanwhile is left for the next run.
export async function reencryptSecrets(
  db: Db,
  schema: Record<string, unknown>,
  encryption: Encryption,
) {
  const retired = new Set(encryption.retiredVersions);
  const report: { table: string; column: string; rows: number }[] = [];
  if (retired.size === 0) return report;

  for (const [tableKey, table] of Object.entries(schema)) {
    if (!is(table, PgTable)) continue;
    const columns = getTableColumns(table);
    const primary = Object.values(columns).filter((column) => column.primary);
    const id = primary.length === 1 ? primary[0] : undefined;
    const candidates = Object.entries(columns).filter(([, column]) =>
      ["text", "jsonb", "json"].includes(column.getSQLType()),
    );
    if (candidates.length === 0) continue;
    if (!id) {
      console.warn(
        `Skipping ${tableKey}: it has no single-column primary key.`,
      );
      continue;
    }

    for (const [columnKey, column] of candidates) {
      const isJson = column.getSQLType() !== "text";
      const patterns = [...retired].map((version) =>
        isJson ? `%"${version}:%` : `${version}:%`,
      );
      let rows = 0;
      let after: unknown = null;
      for (;;) {
        const matches = patterns
          .map((pattern) => sql`${column}::text like ${pattern}`)
          .reduce((left, right) => sql`${left} or ${right}`);
        const batch = await db
          .select({ id, value: column })
          .from(table)
          .where(
            after === null
              ? sql`(${matches})`
              : and(sql`(${matches})`, gt(id, after)),
          )
          .orderBy(asc(id))
          .limit(BATCH);
        for (const row of batch) {
          const result = reencryptValue(row.value, encryption, retired);
          if (!result.changed) continue;
          const updated = await db
            .update(table)
            .set({ [columnKey]: result.value })
            .where(and(eq(id, row.id), eq(column, row.value)))
            .returning({ id });
          rows += updated.length;
        }
        if (batch.length < BATCH) break;
        after = batch.at(-1)?.id ?? null;
      }
      if (rows > 0) report.push({ table: tableKey, column: columnKey, rows });
    }
  }
  return report;
}
