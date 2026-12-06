import type { PulledVault } from "~/features/items/vault-types";

// SPEC.md "Backups". Every value is ciphertext or a public key, so the file is safe at rest.
// The master password and the secret key open it with no server.
export function backupFile(
  account: { accountId: string; salt: string; keyset: string },
  vaults: PulledVault[],
) {
  return {
    format: "soroi-secrets-backup",
    version: 1,
    accountId: account.accountId,
    salt: account.salt,
    keyset: account.keyset,
    vaults: vaults
      .filter((vault) => vault.keyVersion !== null)
      .map((vault) => ({
        id: vault.id,
        kind: vault.kind,
        name: vault.kind === "personal" ? "Personal" : vault.name,
        keyVersion: vault.keyVersion,
        inboxPublic: current(vault)?.inboxPublic ?? "",
        inboxPrivate: current(vault)?.inboxPrivate ?? "",
        // Key n-1 sealed with key n, for each n that has one.
        history: vault.keys
          .filter((key) => key.previousKey)
          .map((key) => ({
            keyVersion: key.keyVersion - 1,
            key: key.previousKey!,
          })),
      })),
    grants: vaults.flatMap((vault) =>
      vault.keys
        .filter((key) => key.myGrant)
        .map((key) => ({
          vaultId: vault.id,
          userId: account.accountId,
          keyVersion: key.keyVersion,
          role: vault.canEdit ? "edit" : "read",
          grant: key.myGrant!,
        })),
    ),
    items: vaults.flatMap((vault) =>
      vault.items.map((item) => ({
        id: item.id,
        vaultId: vault.id,
        version: item.version,
        keyVersion: item.keyVersion,
        createdAt: item.createdAt,
        createdBy: item.createdBy,
        updatedAt: item.updatedAt,
        updatedBy: item.updatedBy,
        source: item.source,
        deletedAt: item.deletedAt,
        valueChangedAt: item.valueChangedAt,
        blob: item.blob,
      })),
    ),
  };
}

const current = (vault: PulledVault) =>
  vault.keys.find((key) => key.keyVersion === vault.keyVersion);
