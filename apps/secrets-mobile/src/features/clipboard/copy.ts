import { sha256 } from "@noble/hashes/sha2.js";
import { toB64url, utf8 } from "@soroi/secrets-crypto";
import { getStringAsync, setStringAsync } from "expo-clipboard";

import { secretsNative } from "../../../modules/secrets-native";

export const CLEAR_AFTER_SECONDS = 30;

// Only a hash of the copied value stays in memory, to check that the clipboard still holds it before clearing.
let copied: { hash: string; until: number } | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

const hash = (text: string) => toB64url(sha256(utf8(text)));

/** Copies a secret and clears the clipboard after 30 s, unless the person copied something else. */
export async function copySecret(text: string) {
  if (secretsNative) {
    await secretsNative.copySecret(text, CLEAR_AFTER_SECONDS);
  } else {
    await setStringAsync(text);
  }
  copied = { hash: hash(text), until: Date.now() + CLEAR_AFTER_SECONDS * 1000 };
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void clearIfDue(), CLEAR_AFTER_SECONDS * 1000);
}

/** Timers stop while the app sleeps. The app calls this again when it comes back to the front. */
export async function clearIfDue() {
  if (!copied || Date.now() < copied.until) return;
  const mine = copied.hash;
  copied = null;
  const current = await getStringAsync().catch(() => "");
  if (current && hash(current) === mine) await setStringAsync("");
}
