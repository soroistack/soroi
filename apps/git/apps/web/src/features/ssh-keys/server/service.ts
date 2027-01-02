import { and, desc, eq } from "drizzle-orm";
import { credentialUser } from "~/features/accounts/server/service";
import { queueAccessNotice } from "~/features/accounts/server/soroi";
import { parsePublicKey } from "~/features/ssh-keys/public-key";
import { sshKeys } from "~/features/ssh-keys/server/schema";
import { db } from "~/platform/db";

type Added =
  | { ok: true; key: Awaited<ReturnType<typeof listKeys>>[number] }
  | { ok: false; status: 400 | 409; message: string };

export async function addKey(
  userId: string,
  rawName: string,
  publicKey: string,
): Promise<Added> {
  const key = parsePublicKey(publicKey);
  if (!key) {
    return {
      ok: false,
      status: 400,
      message:
        "That is not a valid public key. Paste the contents of a .pub file",
    };
  }
  const name = rawName.trim() || key.comment || key.type;
  const [taken] = await db
    .select({ id: sshKeys.id })
    .from(sshKeys)
    .where(eq(sshKeys.fingerprint, key.fingerprint))
    .limit(1);
  if (taken)
    return { ok: false, status: 409, message: "This key is already in use" };
  const [row] = await db
    .insert(sshKeys)
    .values({
      userId,
      name,
      fingerprint: key.fingerprint,
      publicKey: key.authorized,
    })
    .returning();
  if (!row) throw new Error("The new key is missing.");
  await queueAccessNotice(userId, "ssh_key", name);
  return {
    ok: true,
    key: {
      id: row.id,
      name: row.name,
      fingerprint: row.fingerprint,
      keyType: key.type,
      lastUsedAt: row.lastUsedAt,
      createdAt: row.createdAt,
    },
  };
}

export async function listKeys(userId: string) {
  const rows = await db
    .select()
    .from(sshKeys)
    .where(eq(sshKeys.userId, userId))
    .orderBy(desc(sshKeys.createdAt), desc(sshKeys.id));
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    fingerprint: row.fingerprint,
    keyType: row.publicKey.split(" ")[0] ?? "",
    lastUsedAt: row.lastUsedAt,
    createdAt: row.createdAt,
  }));
}

export async function deleteKey(userId: string, id: number) {
  await db
    .delete(sshKeys)
    .where(and(eq(sshKeys.id, id), eq(sshKeys.userId, userId)));
}

export async function userByFingerprint(fingerprint: string) {
  const [row] = await db
    .select({ id: sshKeys.id, userId: sshKeys.userId })
    .from(sshKeys)
    .where(eq(sshKeys.fingerprint, fingerprint))
    .limit(1);
  if (!row) return null;
  await db
    .update(sshKeys)
    .set({ lastUsedAt: new Date() })
    .where(eq(sshKeys.id, row.id));
  return credentialUser(row.userId);
}
