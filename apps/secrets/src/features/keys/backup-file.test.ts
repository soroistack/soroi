import type { PulledVault } from "~/features/items/vault-types";
import {
  accountKeypair,
  accountRecipient,
  fromB64url,
  newAccountKeys,
  newKey,
  newKeypair,
  newSalt,
  newSecretKey,
  openItem,
  openKeyset,
  openOldVaultKey,
  openVaultKey,
  sealInboxPrivate,
  sealItem,
  sealKeyset,
  sealOldVaultKey,
  sealVaultKeyFor,
  toB64url,
  unlockKey,
} from "@soroi/secrets-crypto";
import { expect, it } from "vitest";
import { backupFile } from "~/features/keys/backup-file";

const login = (password: string) => ({
  kind: "login" as const,
  name: "Bank",
  urls: [],
  username: "mari",
  fields: [{ id: "password", label: "Password", type: "secret" as const, value: password }],
  notes: "",
  tags: [],
});

it("opens with the master password and the secret key alone", async () => {
  const accountId = crypto.randomUUID();
  const vaultId = crypto.randomUUID();
  const keys = newAccountKeys();
  const salt = newSalt();
  const secretKey = newSecretKey();
  const auk = await unlockKey({ masterPassword: "pw", secretKey, salt, accountId });
  const v1 = newKey();
  const v2 = newKey();
  const inbox = newKeypair();
  const date = new Date();
  const vault = {
    id: vaultId,
    kind: "personal",
    name: "Personal",
    canEdit: true,
    keyVersion: 2,
    rotateDue: false,
    pendingMembers: [],
    cursor: 2,
    keys: [
      { keyVersion: 1, inboxPublic: "", inboxPrivate: "", previousKey: null, myGrant: null },
      {
        keyVersion: 2,
        inboxPublic: toB64url(inbox.publicKey),
        inboxPrivate: sealInboxPrivate(v2, vaultId, 2, inbox.privateKey),
        previousKey: sealOldVaultKey(v2, vaultId, 1, v1),
        myGrant: sealVaultKeyFor(accountRecipient(keys), vaultId, 2, v2),
      },
    ],
    items: [
      {
        id: "old",
        version: 1,
        keyVersion: 1,
        blob: sealItem(v1, { vaultId, itemId: "old", version: 1 }, login("one")),
        source: "user",
        createdBy: accountId,
        createdAt: date,
        updatedBy: accountId,
        updatedAt: date,
        deletedAt: null,
        valueChangedAt: date,
      },
    ],
  } as unknown as PulledVault;

  const file = JSON.parse(
    JSON.stringify(
      backupFile(
        { accountId, salt: toB64url(salt), keyset: sealKeyset(auk, keys, accountId) },
        [vault],
      ),
    ),
  ) as ReturnType<typeof backupFile>;

  const again = await unlockKey({
    masterPassword: "pw",
    secretKey,
    salt: fromB64url(file.salt),
    accountId: file.accountId,
  });
  const opened = openKeyset(again, file.keyset, file.accountId);
  const grant = file.grants[0]!;
  const newest = openVaultKey(
    accountKeypair(opened),
    grant.vaultId,
    grant.keyVersion,
    grant.grant,
  );
  const older = openOldVaultKey(newest, vaultId, 1, file.vaults[0]!.history[0]!.key);
  const row = file.items[0]!;
  const data = openItem(
    { vaultKey: older, inbox: () => inbox },
    { vaultId, itemId: row.id, version: row.version },
    row.blob,
  );
  expect(data.fields[0]!.value).toBe("one");
  expect(typeof row.createdAt).toBe("string");
  // It makes the slow password key twice, about 3 seconds each on a busy computer.
}, 30_000);
