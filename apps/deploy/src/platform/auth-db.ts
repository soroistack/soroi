import type { Db as AuthDb } from "@soroi/auth";
import type { DbOrTx } from "~/platform/db";
import { sql } from "drizzle-orm";

// Lets @soroi/auth run its SQL on Deploy's own connection or inside a Deploy transaction.
export function authDb(db: DbOrTx): AuthDb {
  return {
    query: async <T>(text: string, params: unknown[] = []) => {
      const parts = text.split(/\$(\d+)/);
      const query = sql.join(
        parts.map((part, index) =>
          index % 2 === 1 ? sql.param(params[Number(part) - 1]) : sql.raw(part),
        ),
      );
      const result = await db.execute(query);
      return result.rows as T[];
    },
    transaction: (fn) => db.transaction((tx) => fn(authDb(tx))),
  };
}
