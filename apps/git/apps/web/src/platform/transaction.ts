import type { BunSQLiteDatabase } from "drizzle-orm/bun-sqlite";
import type { Dialect } from "~/platform/dialect";
import { sql } from "drizzle-orm";

type SqliteDb = BunSQLiteDatabase<Record<string, unknown>>;

export type Tx<D extends SqliteDb = SqliteDb> = Parameters<
  Parameters<D["transaction"]>[0]
>[0];

// A transaction body is a generator. It yields each query through run() or first() and gets the
// result back, so the runner decides how a query executes:
// - SQLite (bun:sqlite) is synchronous and the process shares one connection. The runner executes
//   each query at once and drives the whole body in one synchronous call, so no other request's
//   query can run inside the open transaction. BEGIN IMMEDIATE takes the write lock at once.
// - Postgres gives the transaction its own connection and awaits each query.
// A body can yield only queries on tx. Reads and git calls happen before or after it.
export type Body<T> = (tx: Tx) => Generator<PromiseLike<unknown>, T, unknown>;

export function* run<T>(
  query: PromiseLike<T>,
): Generator<PromiseLike<T>, T, unknown> {
  return (yield query) as T;
}

export function* first<T>(
  query: PromiseLike<T[]>,
): Generator<PromiseLike<T[]>, T | undefined, unknown> {
  const rows = (yield query) as T[];
  return rows[0];
}

interface Prepared {
  _prepare(): { execute(): { sync(): unknown } };
}

function assertQuery(value: unknown): asserts value is Prepared {
  if (
    typeof value !== "object" ||
    value === null ||
    typeof (value as { _prepare?: unknown })._prepare !== "function"
  )
    throw new Error("A transaction body may yield only database queries.");
}

function generatorOf<T>(body: Body<T>, tx: Tx) {
  const gen: unknown = body(tx);
  if (
    typeof gen !== "object" ||
    gen === null ||
    typeof (gen as { next?: unknown }).next !== "function"
  )
    throw new Error("A transaction body must be a generator function.");
  return gen as ReturnType<Body<T>>;
}

function driveSync<T>(gen: Generator<PromiseLike<unknown>, T, unknown>) {
  let step = gen.next();
  while (!step.done) {
    let value: unknown;
    try {
      assertQuery(step.value);
      // The same execution as `await query`, but synchronous.
      value = step.value._prepare().execute().sync();
    } catch (error) {
      step = gen.throw(error);
      continue;
    }
    step = gen.next(value);
  }
  return step.value;
}

async function driveAsync<T>(gen: Generator<PromiseLike<unknown>, T, unknown>) {
  let step = gen.next();
  while (!step.done) {
    let value: unknown;
    try {
      assertQuery(step.value);
      value = await step.value;
    } catch (error) {
      step = gen.throw(error);
      continue;
    }
    step = gen.next(value);
  }
  return step.value;
}

// An arbitrary key for pg_advisory_xact_lock. Postgres transactions take it first, so they run one at
// a time, like SQLite's single writer: a body that reads and then writes sees no other
// transaction's write in between.
const TRANSACTION_LOCK = 7_301_002;

export function transactionRunner(database: unknown, dialect: Dialect) {
  if (dialect === "pg") {
    const pg = database as {
      transaction<R>(fn: (tx: Tx) => Promise<R>): Promise<R>;
    };
    return function withTransaction<T>(body: Body<T>): Promise<T> {
      return pg.transaction(async (tx) => {
        await (
          tx as unknown as { execute(query: unknown): Promise<unknown> }
        ).execute(sql`select pg_advisory_xact_lock(${TRANSACTION_LOCK})`);
        return driveAsync(generatorOf(body, tx));
      });
    };
  }
  const sqlite = database as SqliteDb;
  // The executor runs at once, so the whole transaction runs inside this call. A throw rejects.
  return function withTransaction<T>(body: Body<T>): Promise<T> {
    return new Promise<T>((resolve) => {
      resolve(
        sqlite.transaction((tx) => driveSync(generatorOf(body, tx)), {
          behavior: "immediate",
        }),
      );
    });
  };
}
