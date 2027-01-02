// Soroi project keys: one public key (pk_) and one secret key (sk_) per project, made on the SDK keys page of
// Soroi Deploy. Account owns the "keys" schema and its migrations. Monitor, Analytics and Issues read it to check the keys they get.
// Import it only in server code.
import { createHash, randomBytes } from "node:crypto";

export const KEY_PRODUCTS = ["errors", "analytics", "issues", "email"] as const;
export type KeyProduct = (typeof KEY_PRODUCTS)[number];

// The public key is in every browser bundle, so it reaches only these products.
export const PUBLIC_PRODUCTS: readonly KeyProduct[] = ["errors", "analytics"];

export const KEY_PRODUCT_NAMES: Record<KeyProduct, string> = {
  errors: "Errors",
  analytics: "Analytics",
  issues: "Issues",
  email: "Email",
};

export function isKeyProduct(value: string): value is KeyProduct {
  return (KEY_PRODUCTS as readonly string[]).includes(value);
}

export function hashSecretKey(secret: string) {
  return createHash("sha256").update(secret).digest("hex");
}

// Only Deploy calls it. The secret key is shown once; the database keeps its hash.
export function newKeyPair() {
  const publicKey = `pk_${randomBytes(16).toString("hex")}`;
  const secretKey = `sk_${randomBytes(32).toString("base64url")}`;
  return { publicKey, secretKey, secretHash: hashSecretKey(secretKey), secretHint: secretKey.slice(-4) };
}

export type ProjectKey = {
  id: string;
  workspaceId: string;
  name: string;
  products: KeyProduct[];
  createdBy: string | null;
  secret: boolean;
};

export type KeyCheck = { ok: true; key: ProjectKey } | { ok: false; status: 401 | 403; error: string };

type Query = (sql: string, params: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;

type Row = { id: string; workspace_id: string; name: string; products: string[]; created_by: string | null };

// Revoking a key takes up to a minute to reach the apps. Monitor and Analytics check a key on every event.
const CACHE_MS = 60_000;
const cache = new Map<string, { row: Row | null; at: number }>();

async function findKey(query: Query, key: string, secret: boolean): Promise<Row | null> {
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.row;
  const column = secret ? "secret_hash" : "public_key";
  const value = secret ? hashSecretKey(key) : key;
  const { rows } = await query(
    `select id, workspace_id, name, products, created_by from keys.project_keys
     where ${column} = $1 and revoked_at is null`,
    [value],
  );
  const row = (rows[0] as Row | undefined) ?? null;
  if (cache.size > 5_000) cache.clear();
  cache.set(key, { row, at: Date.now() });
  if (row) {
    // At most once per cache period, and never in the way of the request.
    void query(
      `update keys.project_keys set last_used_at = now()
       where id = $1 and (last_used_at is null or last_used_at < now() - interval '10 minutes')`,
      [row.id],
    ).catch(() => undefined);
  }
  return row;
}

async function readKey(query: Query, key: string | null): Promise<KeyCheck> {
  const trimmed = key?.trim() ?? "";
  const secret = trimmed.startsWith("sk_");
  if (!secret && !trimmed.startsWith("pk_")) {
    return { ok: false, status: 401, error: "No Soroi project key. Copy it from Soroi Deploy, SDK keys." };
  }
  const row = await findKey(query, trimmed, secret);
  if (!row) return { ok: false, status: 401, error: "Unknown or revoked Soroi project key." };
  return {
    ok: true,
    key: {
      id: row.id,
      workspaceId: row.workspace_id,
      name: row.name,
      products: row.products.filter(isKeyProduct),
      createdBy: row.created_by,
      secret,
    },
  };
}

export async function checkProjectKey(query: Query, key: string | null, product: KeyProduct): Promise<KeyCheck> {
  const check = await readKey(query, key);
  if (!check.ok) return check;
  const name = KEY_PRODUCT_NAMES[product];
  if (!check.key.secret && !PUBLIC_PRODUCTS.includes(product)) {
    return { ok: false, status: 403, error: `${name} needs the secret key (sk_...). Never put it in browser code.` };
  }
  if (!check.key.products.includes(product)) {
    return { ok: false, status: 403, error: `The key "${check.key.name}" may not use ${name}. Make a key with ${name} in Soroi Deploy, SDK keys.` };
  }
  return check;
}

// A key with one of these may send feedback (bug reports and ideas) to Issues.
export const FEEDBACK_PRODUCTS: readonly KeyProduct[] = ["errors", "issues"];

// The public key works too: feedback only writes. The error never names the key, because everyone can read a public key.
export async function checkFeedbackKey(query: Query, key: string | null): Promise<KeyCheck> {
  const check = await readKey(query, key);
  if (check.ok && !check.key.products.some((product) => FEEDBACK_PRODUCTS.includes(product))) {
    return { ok: false, status: 403, error: "This key may not send feedback. Make a key with Errors or Issues in Soroi Deploy, SDK keys." };
  }
  return check;
}

// Server SDK calls send "Authorization: Bearer sk_...". Monitor also takes X-Soroi-Key and ?key=.
export function keyFromRequest(request: Request) {
  const bearer = request.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];
  return bearer ?? request.headers.get("x-soroi-key") ?? new URL(request.url).searchParams.get("key");
}

export function clearProjectKeyCache() {
  cache.clear();
}
