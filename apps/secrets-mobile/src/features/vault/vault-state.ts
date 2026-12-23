import type { AccountKeys, ItemData } from "@soroi/secrets-crypto";
import type { E2eAccount } from "~/features/api/e2e";
import type { KeyRing } from "~/features/sync/engine";
import type { PasswordReason, UnlockRecord } from "~/features/unlock/policy";
import type { ViewItem, ViewVault } from "~/features/vault/view";
import { useSyncExternalStore } from "react";
import {
  deriveAuk,
  fromB64url,
  newKey,
  openKeyset,
  sealKeyset,
} from "@soroi/secrets-crypto";
import { randomUUID } from "expo-crypto";
import { hasHardwareAsync, isEnrolledAsync } from "expo-local-authentication";
import { AppState } from "react-native";
import { onSignOut } from "~/features/account/session";
import { isApiError } from "~/features/api/client";
import { e2e } from "~/features/api/e2e";
import { clearAutofill, writeAutofill } from "~/features/autofill/autofill";
import { clearIfDue } from "~/features/clipboard/copy";
import { deriveK1 } from "~/features/crypto/kdf";
import {
  ensureDevice,
  forgetDeviceRegistration,
} from "~/features/devices/device";
import { getMeta, setMeta, sqliteStore, wipeStore } from "~/features/store/db";
import {
  keyRing,
  openBlob,
  queueEdit,
  syncVaults,
} from "~/features/sync/engine";
import { passwordReason } from "~/features/unlock/policy";
import {
  forgetAll,
  forgetLocalKey,
  loadLocalKey,
  loadSecretKey,
  saveLocalKey,
  saveSecretKey,
} from "~/features/unlock/secure";
import { buildItems, buildVaults } from "~/features/vault/view";

import { secretsNative } from "../../../modules/secrets-native";

/** Locks the vault when the app stayed in the background this long. */
const LOCK_AFTER_MS = 2 * 60 * 1000;

export type VaultStatus =
  | { status: "loading" }
  | { status: "offline"; message: string }
  | { status: "no-account" }
  | { status: "needs-device" }
  | { status: "locked"; reason: PasswordReason | null; biometrics: boolean }
  | { status: "unlocked" };

export type VaultState = VaultStatus & {
  vaults: ViewVault[];
  items: ViewItem[];
  syncing: boolean;
  syncError: string | null;
  syncedAt: number | null;
};

const empty = {
  vaults: [],
  items: [],
  syncing: false,
  syncError: null,
  syncedAt: null,
};
let state: VaultState = { status: "loading", ...empty };
const listeners = new Set<() => void>();

function set(patch: Partial<VaultState> & Partial<VaultStatus>) {
  state = { ...state, ...patch } as VaultState;
  for (const listener of listeners) listener();
}

export function useVault() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => state,
  );
}

// Held only while unlocked. Lock drops every reference.
let session: { accountId: string; keys: AccountKeys; ring: KeyRing } | null =
  null;

export const unlockedKeys = () => session;

const ACCOUNT = "account";
const UNLOCK = "unlock";
const LOCAL_KEYSET = "local-keyset";
const BIOMETRICS = "biometrics";
const AUTOFILL = "autofill";

async function biometricsAvailable() {
  try {
    return (await hasHardwareAsync()) && (await isEnrolledAsync());
  } catch {
    return false;
  }
}

export async function biometricsOn() {
  return (
    (await getMeta<boolean>(BIOMETRICS)) !== false &&
    (await biometricsAvailable())
  );
}

const encKeypair = (keys: AccountKeys) => ({
  privateKey: keys.encPrivate,
  publicKey: keys.encPublic,
});

const bootTime = () => secretsNative?.bootTime() ?? 0;

/** Called after sign-in and at start-up. Works offline once the account is on the phone. */
export async function startVault() {
  set({ status: "loading", ...empty });
  let account = await getMeta<E2eAccount>(ACCOUNT);
  if (!account) {
    try {
      account = await e2e.account();
    } catch (error) {
      if (isApiError(error, "unauthorized")) return;
      return set({
        status: "offline",
        message: error instanceof Error ? error.message : "No connection.",
      });
    }
    if (!account) return set({ status: "no-account" });
    await setMeta(ACCOUNT, account);
  }
  if (!(await loadSecretKey())) return set({ status: "needs-device" });
  await toLocked();
}

async function toLocked() {
  const biometrics = await biometricsOn();
  const reason = passwordReason(
    await getMeta<UnlockRecord>(UNLOCK),
    { time: Date.now(), bootTime: bootTime() },
    biometrics && Boolean(await getMeta<string>(LOCAL_KEYSET)),
  );
  set({
    status: "locked",
    reason,
    biometrics: biometrics && reason === null,
    ...empty,
  });
}

export async function unlockWithPassword(masterPassword: string) {
  const account = await getMeta<E2eAccount>(ACCOUNT);
  const secretKey = await loadSecretKey();
  if (!account || !secretKey)
    throw new Error("This phone has no vault keys yet.");
  const k1 = await deriveK1(masterPassword, fromB64url(account.salt));
  const auk = deriveAuk(k1, secretKey, account.accountId);
  let keys: AccountKeys;
  try {
    keys = openKeyset(auk, account.keyset, account.accountId);
  } catch {
    throw new Error(
      "Wrong master password, or the secret key belongs to another account.",
    );
  }
  await setMeta(UNLOCK, {
    passwordAt: Date.now(),
    bootTime: bootTime(),
  } satisfies UnlockRecord);
  if (await biometricsOn())
    await rememberForBiometrics(keys, account.accountId);
  await enter(account.accountId, keys);
}

// The phone's own copy of the keyset, sealed with a random local key that Face ID or a fingerprint releases.
// It uses the package's keyset box with the local key in place of the auk. It never leaves the phone.
async function rememberForBiometrics(keys: AccountKeys, accountId: string) {
  try {
    const localKey = newKey();
    await saveLocalKey(localKey);
    await setMeta(LOCAL_KEYSET, sealKeyset(localKey, keys, accountId));
  } catch {
    await setMeta(LOCAL_KEYSET, null);
  }
}

export async function unlockWithBiometrics() {
  const account = await getMeta<E2eAccount>(ACCOUNT);
  const sealed = await getMeta<string>(LOCAL_KEYSET);
  if (!account || !sealed) return toLocked();
  let keys: AccountKeys;
  try {
    const localKey = await loadLocalKey();
    if (!localKey) throw new Error("No local key.");
    keys = openKeyset(localKey, sealed, account.accountId);
  } catch {
    // Cancelled, or the biometrics changed and the key is gone. The master password still works.
    return set({
      status: "locked",
      reason: "biometrics-off",
      biometrics: false,
    });
  }
  await enter(account.accountId, keys);
}

async function enter(accountId: string, keys: AccountKeys) {
  const ring = keyRing(await sqliteStore.vaults(), encKeypair(keys));
  session = { accountId, keys, ring };
  set({ status: "unlocked" });
  await refreshView();
  void sync();
  // Keeps the name and "last seen" fresh in the device list. Offline, the next unlock tries again.
  void ensureDevice().catch(() => undefined);
}

export function lock() {
  session = null;
  set({ status: "locked", reason: null, biometrics: false, ...empty });
  void toLocked();
}

async function refreshView() {
  if (!session) return;
  const [vaults, items, outbox] = await Promise.all([
    sqliteStore.vaults(),
    sqliteStore.items(),
    sqliteStore.outbox(),
  ]);
  session.ring = keyRing(vaults, encKeypair(session.keys));
  const view = buildItems(items, outbox, session.ring);
  set({ vaults: buildVaults(vaults, session.ring), items: view });
  if (await getMeta<boolean>(AUTOFILL))
    void writeAutofill(view).catch(() => undefined);
}

let running: Promise<void> | null = null;

export function sync() {
  running ??= (async () => {
    if (!session) return;
    set({ syncing: true });
    try {
      await refreshAccount();
      const keys = session.keys;
      await syncVaults(
        sqliteStore,
        { pull: e2e.pull, push: e2e.push },
        encKeypair(keys),
      );
      set({ syncError: null, syncedAt: Date.now() });
    } catch (error) {
      if (!isApiError(error, "unauthorized")) {
        set({
          syncError: error instanceof Error ? error.message : "Sync failed.",
        });
      }
    } finally {
      set({ syncing: false });
      await refreshView();
      running = null;
    }
  })();
  return running;
}

// A new master password on the web re-seals the keyset. The next password unlock needs the new box.
async function refreshAccount() {
  const fresh = await e2e.account();
  if (fresh) await setMeta(ACCOUNT, fresh);
}

export async function saveItem(input: {
  vaultId: string;
  itemId?: string;
  data: ItemData;
}) {
  if (!session) throw new Error("Unlock first.");
  const itemId = input.itemId ?? randomUUID();
  await queueEdit(sqliteStore, session.ring, {
    vaultId: input.vaultId,
    itemId,
    data: input.data,
    deleted: false,
  });
  await refreshView();
  void sync();
  return itemId;
}

/** The vaults and items as the screens see them. The relay agent reads them outside React. */
export const vaultSnapshot = () => state;

/**
 * Writes one item for an agent's relay request (SPEC.md "Relay"). It holds the sync lock, so the
 * person's own edits never go out with the agent's request id, and the agent's edit never goes out as theirs.
 */
export async function writeForAgent(
  input: { vaultId: string; itemId: string; data: ItemData; deleted: boolean },
  requestId: string,
) {
  if (!session) throw new Error("Secrets on this phone is locked.");
  await sync();
  while (running) await running;
  const work = (async () => {
    if (!session) throw new Error("Secrets on this phone is locked.");
    if ((await sqliteStore.outbox()).some((row) => row.id === input.itemId))
      throw new Error("This item has an unsaved change on the phone.");
    await queueEdit(sqliteStore, session.ring, input);
    const pushed = await syncVaults(
      sqliteStore,
      { pull: e2e.pull, push: e2e.push },
      encKeypair(session.keys),
      { itemId: input.itemId, requestId },
    ).then(
      () => null,
      (error: unknown) => error,
    );
    // A row left in the outbox would later go out as the person's own edit.
    const left = (await sqliteStore.outbox()).find(
      (row) => row.id === input.itemId,
    );
    if (left) await sqliteStore.removeOutbox(left.id);
    await refreshView();
    if (pushed) throw pushed;
    if (left) throw new Error(left.error ?? "The server did not take it.");
  })();
  running = work.then(
    () => undefined,
    () => undefined,
  );
  void running.then(() => {
    running = null;
  });
  return work;
}

export async function setTrashed(item: ViewItem, deleted: boolean) {
  if (!session) throw new Error("Unlock first.");
  await queueEdit(sqliteStore, session.ring, {
    vaultId: item.vaultId,
    itemId: item.id,
    data: item.data,
    deleted,
  });
  await refreshView();
  void sync();
}

export type HistoryEntry = {
  version: number;
  /** Null when this phone holds no key for that version. */
  data: ItemData | null;
  updatedAt: string;
  source: string;
  deleted: boolean;
  valueChanged: boolean;
};

/** Every saved version of an item, newest first (SPEC.md "History"). Needs the server. */
export async function loadHistory(item: {
  id: string;
  vaultId: string;
}): Promise<HistoryEntry[]> {
  if (!session) throw new Error("Unlock first.");
  const ring = session.ring;
  const rows = await e2e.history(item.id);
  return rows.map((row) => {
    let data: ItemData | null = null;
    try {
      data = openBlob(
        ring,
        item.vaultId,
        item.id,
        row.version,
        row.keyVersion,
        row.blob,
      );
    } catch {
      data = null;
    }
    return {
      version: row.version,
      data,
      updatedAt: row.updatedAt,
      source: row.source,
      deleted: row.deleted,
      valueChanged: row.valueChanged,
    };
  });
}

/** Sends an edit the server refused once more, or drops it. */
export async function retryEdit(itemId: string, discard: boolean) {
  const row = (await sqliteStore.outbox()).find((r) => r.id === itemId);
  if (!row) return;
  if (discard) await sqliteStore.removeOutbox(itemId);
  else await sqliteStore.saveOutbox({ ...row, error: null });
  await refreshView();
  if (!discard) void sync();
}

/** The new phone got the secret key from another device or the recovery kit. */
export async function setSecretKey(secretKey: Uint8Array) {
  await saveSecretKey(secretKey);
  await toLocked();
}

export async function setBiometrics(on: boolean) {
  await setMeta(BIOMETRICS, on);
  if (!on) {
    await setMeta(LOCAL_KEYSET, null);
    await forgetLocalKey().catch(() => undefined);
  } else if (session) {
    await rememberForBiometrics(session.keys, session.accountId);
  }
}

export async function setAutofill(on: boolean) {
  await setMeta(AUTOFILL, on);
  if (on) await writeAutofill(state.items);
  else await clearAutofill();
}

export const autofillOn = async () => Boolean(await getMeta<boolean>(AUTOFILL));

// Sign-out, and a token the server refused (a revoked device), remove every key and the local copy.
onSignOut(async () => {
  session = null;
  await clearAutofill().catch(() => undefined);
  await forgetAll();
  forgetDeviceRegistration();
  await wipeStore();
  set({ status: "loading", ...empty });
});

let backgroundAt = 0;
AppState.addEventListener("change", (next) => {
  if (next === "background") backgroundAt = Date.now();
  if (next !== "active") return;
  void clearIfDue();
  if (session && backgroundAt && Date.now() - backgroundAt > LOCK_AFTER_MS)
    lock();
  else if (session) void sync();
  backgroundAt = 0;
});
