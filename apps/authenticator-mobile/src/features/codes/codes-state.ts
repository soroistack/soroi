import type { ImportedCode } from "@soroi/secrets-crypto";
import type { Code } from "~/features/codes/codes";
import { useSyncExternalStore } from "react";
import { fromB64url, newKey, toB64url } from "@soroi/secrets-crypto";
import { randomUUID } from "expo-crypto";
import { File, Paths } from "expo-file-system";
import {
  getItemAsync,
  setItemAsync,
  WHEN_UNLOCKED_THIS_DEVICE_ONLY,
} from "expo-secure-store";
import { addCodes, openCodes, sealCodes } from "~/features/codes/codes";

// Works without an account: the codes live only on this phone, sealed in one file.
const KEY_NAME = "authenticator-key";
const file = () => new File(Paths.document, "codes.sealed");

type State = {
  status: "loading" | "ready" | "error";
  codes: Code[];
  error?: string;
};
let state: State = { status: "loading", codes: [] };
let key: Uint8Array | null = null;
const listeners = new Set<() => void>();

function set(next: State) {
  state = next;
  for (const listener of listeners) listener();
}

async function loadKey() {
  const stored = await getItemAsync(KEY_NAME);
  if (stored) return fromB64url(stored);
  const fresh = newKey();
  await setItemAsync(KEY_NAME, toB64url(fresh), {
    keychainAccessible: WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
  return fresh;
}

export async function startCodes() {
  try {
    key = await loadKey();
    const stored = file();
    const codes = stored.exists ? openCodes(key, await stored.text()) : [];
    set({ status: "ready", codes });
  } catch (cause) {
    set({ status: "error", codes: [], error: (cause as Error).message });
  }
}

async function save(codes: Code[]) {
  if (!key) throw new Error("The codes are not loaded yet.");
  const stored = file();
  if (!stored.exists) stored.create();
  await stored.write(sealCodes(key, codes));
  set({ status: "ready", codes });
}

/** Adds scanned or imported codes. Returns how many were new. */
export async function addImported(imported: ImportedCode[]) {
  const { list, added } = addCodes(state.codes, imported, randomUUID);
  if (added > 0) await save(list);
  return added;
}

export async function removeCode(id: string) {
  await save(state.codes.filter((code) => code.id !== id));
}

export const useCodes = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
  );
