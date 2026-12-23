import {
  deriveRecoveryKey,
  formatKeyText,
  fromB64url,
  newAccountKeys,
  newKey,
  newKeypair,
  newSalt,
  newSecretKey,
  openKeyset,
  openRecoveryKeyset,
  parseKeyText,
  sealInboxPrivate,
  sealKeyset,
  sealRecoveryKeyset,
  sealVaultKeyFor,
  signKeyBundle,
  toB64url,
  unlockKey,
  type AccountKeys,
} from "@soroi/secrets-crypto";
import { trpcClient } from "~/platform/trpc-client";

export interface StoredAccount {
  accountId: string;
  salt: string;
  keyset: string;
  recoveryKeyset: string;
}

export interface RecoveryKit {
  secretKeyText: string;
  recoveryCodeText: string;
}

// First use: makes the account keys, the secret key and the recovery code on this device,
// then a personal vault. The server gets only public keys and sealed boxes.
export async function createAccount(input: {
  accountId: string;
  masterPassword: string;
  onProgress?: (done: number) => void;
}) {
  const salt = newSalt();
  const secretKey = newSecretKey();
  const recoveryCode = newSecretKey();
  const keys = newAccountKeys();
  const auk = await unlockKey({
    masterPassword: input.masterPassword,
    secretKey,
    salt,
    accountId: input.accountId,
    onProgress: input.onProgress,
  });
  await trpcClient.e2e.account.create.mutate({
    salt: toB64url(salt),
    encPublic: toB64url(keys.encPublic),
    sigPublic: toB64url(keys.sigPublic),
    keyBundleSig: signKeyBundle(keys, input.accountId),
    keyset: sealKeyset(auk, keys, input.accountId),
    recoveryKeyset: sealRecoveryKeyset(
      deriveRecoveryKey(recoveryCode, input.accountId),
      keys,
      input.accountId,
    ),
  });
  await createVault(keys, { kind: "personal", name: "Personal" });
  const kit: RecoveryKit = {
    secretKeyText: formatKeyText("A1", secretKey),
    recoveryCodeText: formatKeyText("R1", recoveryCode),
  };
  return { keys, kit };
}

export async function unlockAccount(input: {
  account: StoredAccount;
  masterPassword: string;
  secretKeyText: string;
  onProgress?: (done: number) => void;
}): Promise<AccountKeys> {
  const auk = await unlockKey({
    masterPassword: input.masterPassword,
    secretKey: parseKeyText("A1", input.secretKeyText),
    salt: fromB64url(input.account.salt),
    accountId: input.account.accountId,
    onProgress: input.onProgress,
  });
  try {
    return openKeyset(auk, input.account.keyset, input.account.accountId);
  } catch {
    throw new Error("Wrong master password or secret key.");
  }
}

// A lost master password: the recovery code opens the keys, then a new master password
// and a new secret key seal them again. Items and vault keys do not change.
export async function recoverAccount(input: {
  account: StoredAccount;
  recoveryCodeText: string;
  newMasterPassword: string;
  onProgress?: (done: number) => void;
}) {
  let keys: AccountKeys;
  try {
    keys = openRecoveryKeyset(
      deriveRecoveryKey(
        parseKeyText("R1", input.recoveryCodeText),
        input.account.accountId,
      ),
      input.account.recoveryKeyset,
      input.account.accountId,
    );
  } catch {
    throw new Error("This recovery code does not open your vault.");
  }
  const secretKey = newSecretKey();
  const auk = await unlockKey({
    masterPassword: input.newMasterPassword,
    secretKey,
    salt: fromB64url(input.account.salt),
    accountId: input.account.accountId,
    onProgress: input.onProgress,
  });
  await trpcClient.e2e.account.updateKeyset.mutate({
    keyset: sealKeyset(auk, keys, input.account.accountId),
  });
  return {
    keys,
    kit: {
      secretKeyText: formatKeyText("A1", secretKey),
      recoveryCodeText: input.recoveryCodeText.trim().toUpperCase(),
    },
  };
}

export async function createVault(
  keys: AccountKeys,
  input: { kind: "team" | "personal"; name: string },
) {
  const id = crypto.randomUUID();
  const vaultKey = newKey();
  const inbox = newKeypair();
  return trpcClient.e2e.vaults.create.mutate({
    id,
    kind: input.kind,
    name: input.name,
    inboxPublic: toB64url(inbox.publicKey),
    inboxPrivate: sealInboxPrivate(vaultKey, id, 1, inbox.privateKey),
    myGrant: sealVaultKeyFor(keys.encPublic, id, 1, vaultKey),
  });
}
