import type { KeyProduct } from "@soroi/suite/project-keys";
import type { AuditActor } from "~/features/audit/server/service";
import type { DbOrTx } from "~/platform/db";
import { newKeyPair } from "@soroi/suite/project-keys";
import { identityQuery } from "~/features/accounts/server/service";
import { recordEvent } from "~/features/audit/server/service";

// SDK keys live in schema "keys" of Account's database. Account runs the migrations and grants
// Deploy its rights; Monitor, Analytics and Issues check the keys that the SDK sends.
// The audit events go to Deploy's own database, so they are not in one transaction with the key.

interface KeyRow {
  id: string;
  name: string;
  public_key: string;
  secret_hint: string;
  products: string[];
  created_at: Date;
  last_used_at: Date | null;
}

export async function listSdkKeys(workspaceId: string) {
  const { rows } = await identityQuery<KeyRow>(
    `select id, name, public_key, secret_hint, products, created_at, last_used_at
     from keys.project_keys where workspace_id = $1 and revoked_at is null
     order by created_at desc`,
    [workspaceId],
  );
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    publicKey: row.public_key,
    secretHint: row.secret_hint,
    products: row.products,
    createdAt: row.created_at,
    lastUsedAt: row.last_used_at,
  }));
}

// The secret key leaves the server only in this answer. The database keeps its hash.
export async function createSdkKey(
  db: DbOrTx,
  input: {
    workspaceId: string;
    actor: AuditActor;
    name: string;
    products: KeyProduct[];
  },
) {
  const products = [...new Set(input.products)];
  const pair = newKeyPair();
  const { rows } = await identityQuery<{ id: string }>(
    `insert into keys.project_keys
       (workspace_id, name, public_key, secret_hash, secret_hint, products, created_by)
     values ($1, $2, $3, $4, $5, $6, $7) returning id`,
    [
      input.workspaceId,
      input.name,
      pair.publicKey,
      pair.secretHash,
      pair.secretHint,
      products,
      input.actor.id,
    ],
  );
  const id = rows[0]?.id;
  if (!id) throw new Error("SDK key insert returned no row.");
  await recordEvent(db, {
    workspaceId: input.workspaceId,
    actor: input.actor,
    type: "sdk_key.created",
    subject: { type: "sdk_key", id, label: input.name },
    details: { products },
  });
  return {
    id,
    name: input.name,
    publicKey: pair.publicKey,
    secretKey: pair.secretKey,
  };
}

// Apps cache a key for up to a minute, so a revoked key stops working within that time.
export async function revokeSdkKey(
  db: DbOrTx,
  args: { workspaceId: string; actor: AuditActor; id: string },
) {
  const { rows } = await identityQuery<{ name: string }>(
    `update keys.project_keys set revoked_at = now()
     where id = $1 and workspace_id = $2 and revoked_at is null
     returning name`,
    [args.id, args.workspaceId],
  );
  const row = rows[0];
  if (!row) return false;
  await recordEvent(db, {
    workspaceId: args.workspaceId,
    actor: args.actor,
    type: "sdk_key.revoked",
    subject: { type: "sdk_key", id: args.id, label: row.name },
  });
  return true;
}
