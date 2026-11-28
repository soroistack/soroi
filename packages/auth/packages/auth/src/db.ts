import { AuthConfigError } from "./errors.js";

export type Row = Record<string, unknown>;

/** The only thing the package needs from the app's database driver. Placeholders are `$1`, `$2`, … */
export interface Db {
  query<T extends Row = Row>(sql: string, params?: unknown[]): Promise<T[]>;
  transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T>;
}

type BunSqlLike = {
  unsafe(sql: string, params?: unknown[]): Promise<unknown>;
  begin<T>(fn: (tx: BunSqlLike) => Promise<T>): Promise<T>;
};

const asRows = <T>(value: unknown): T[] => Array.from(value as ArrayLike<T>);

function flat(db: Omit<Db, "transaction">): Db {
  const self: Db = { query: db.query, transaction: (fn) => fn(self) };
  return self;
}

/** Bun's built-in Postgres client: `bunSql(new Bun.SQL(url))` or `bunSql(Bun.sql)`. */
export function bunSql(sql: BunSqlLike): Db {
  return {
    query: async (text, params = []) => asRows(await sql.unsafe(text, params)),
    transaction: (fn) =>
      sql.begin((tx) => fn(flat({ query: async (text, params = []) => asRows(await tx.unsafe(text, params)) }))),
  };
}

/** postgres.js: `postgresJs(postgres(url))`. */
export const postgresJs = (sql: BunSqlLike): Db => bunSql(sql);

type PgQueryable = { query(text: string, values?: unknown[]): Promise<{ rows: unknown[] }> };
type PgPoolLike = PgQueryable & { connect(): Promise<PgQueryable & { release(): void }> };

/** node-postgres: `pg(new Pool({ connectionString }))`. Drizzle apps can pass `db.$client`. */
export function pg(pool: PgPoolLike | PgQueryable): Db {
  const query = async <T>(client: PgQueryable, text: string, params: unknown[] = []) =>
    (await client.query(text, params)).rows as T[];
  return {
    query: (text, params) => query(pool, text, params),
    async transaction(fn) {
      const hasPool = "connect" in pool;
      const client = hasPool ? await (pool as PgPoolLike).connect() : pool;
      try {
        await client.query("begin");
        const result = await fn(flat({ query: (text, params) => query(client, text, params) }));
        await client.query("commit");
        return result;
      } catch (error) {
        await client.query("rollback");
        throw error;
      } finally {
        if (hasPool) (client as unknown as { release(): void }).release();
      }
    },
  };
}

export function resolveDb(db: Db | string): Db {
  if (typeof db !== "string") return db;
  const bun = (globalThis as { Bun?: { SQL: new (url: string) => BunSqlLike } }).Bun;
  if (!bun) {
    throw new AuthConfigError(
      "a database URL works only on Bun. On Node, pass your driver: `db: pg(pool)` or `db: postgresJs(sql)`.",
    );
  }
  return bunSql(new bun.SQL(db));
}

export function quoteSchema(schema: string): string {
  if (!/^[a-z_][a-z0-9_]{0,62}$/.test(schema)) {
    throw new AuthConfigError(`schema "${schema}" must be lower case letters, digits and _.`);
  }
  return `"${schema}"`;
}
