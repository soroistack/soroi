import type { DbOrTx } from "~/platform/db";
import { listResources } from "~/features/cloud-resources/server/service";
import { parseOpenSshPublicKey } from "~/features/ssh-keys/ssh-keys";

export async function listSshKeys(db: DbOrTx, workspaceId: string) {
  const keys = await listResources(db, workspaceId, "ssh_key");
  return keys.map((key) => {
    const parsed = parseOpenSshPublicKey(key.data.publicKey);
    return {
      id: key.id,
      name: key.name,
      fingerprint: key.data.fingerprint,
      publicKey: key.data.publicKey,
      algorithm: parsed.ok ? parsed.key.algorithm : null,
      createdAt: key.createdAt,
    };
  });
}
