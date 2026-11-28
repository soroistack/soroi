import type { drizzleAdapter } from "better-auth/adapters/drizzle";
import { hashToken } from "~/platform/encryption";

type AdapterFactory = ReturnType<typeof drizzleAdapter>;
type Adapter = ReturnType<AdapterFactory>;
type WhereClause = { field: string; value: unknown }[] | undefined;

const TOKEN_MODEL = "oauthAccessToken";
const TOKEN_FIELDS = new Set(["accessToken", "refreshToken"]);

function hashFields<T extends Record<string, unknown>>(
  model: string,
  data: T,
): T {
  if (model !== TOKEN_MODEL) return data;
  const copy: Record<string, unknown> = { ...data };
  for (const field of TOKEN_FIELDS) {
    const value = copy[field];
    if (typeof value === "string") copy[field] = hashToken(value);
  }
  return copy as T;
}

function hashWhere<W extends WhereClause>(model: string, where: W): W {
  if (model !== TOKEN_MODEL || !where) return where;
  return where.map((clause) =>
    TOKEN_FIELDS.has(clause.field) && typeof clause.value === "string"
      ? { ...clause, value: hashToken(clause.value) }
      : clause,
  ) as W;
}

function wrap(adapter: Adapter): Adapter {
  return {
    ...adapter,
    create: (args) =>
      adapter.create({ ...args, data: hashFields(args.model, args.data) }),
    findOne: (args) =>
      adapter.findOne({ ...args, where: hashWhere(args.model, args.where) }),
    findMany: (args) =>
      adapter.findMany({ ...args, where: hashWhere(args.model, args.where) }),
    count: (args) =>
      adapter.count({ ...args, where: hashWhere(args.model, args.where) }),
    update: (args) =>
      adapter.update({
        ...args,
        where: hashWhere(args.model, args.where),
        update: hashFields(args.model, args.update),
      }),
    updateMany: (args) =>
      adapter.updateMany({
        ...args,
        where: hashWhere(args.model, args.where),
        update: hashFields(args.model, args.update),
      }),
    delete: (args) =>
      adapter.delete({ ...args, where: hashWhere(args.model, args.where) }),
    deleteMany: (args) =>
      adapter.deleteMany({ ...args, where: hashWhere(args.model, args.where) }),
    transaction: (callback) =>
      adapter.transaction((trx) => callback(wrap(trx as Adapter))),
  };
}

// Stores the MCP plugin's OAuth access and refresh tokens as sha256 hashes.
// The plugin returns the plain tokens to the client before they reach the adapter, so it works unchanged.
// Lookups by token hash the presented value first.
export function withHashedOAuthTokens(factory: AdapterFactory): AdapterFactory {
  return (options) => wrap(factory(options));
}
