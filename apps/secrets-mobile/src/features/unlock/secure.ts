import { fromB64url, toB64url } from "@soroi/secrets-crypto";
import {
  deleteItemAsync,
  getItemAsync,
  setItemAsync,
  WHEN_PASSCODE_SET_THIS_DEVICE_ONLY,
  WHEN_UNLOCKED_THIS_DEVICE_ONLY,
} from "expo-secure-store";

// SecureStore keeps values in the iOS Keychain and in Android Keystore-backed storage, never in backups.
// The secret key opens nothing alone: it needs the master password too.
// The local key opens the phone's copy of the keyset, and only after Face ID or a fingerprint.

const SECRET_KEY = "secret-key";
const LOCAL_KEY = "local-key";
const DEVICE = "device";

export async function loadSecretKey() {
  const value = await getItemAsync(SECRET_KEY, {
    keychainAccessible: WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
  return value ? fromB64url(value) : null;
}

export async function saveSecretKey(key: Uint8Array) {
  await setItemAsync(SECRET_KEY, toB64url(key), {
    keychainAccessible: WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

export async function saveLocalKey(key: Uint8Array) {
  await setItemAsync(LOCAL_KEY, toB64url(key), {
    requireAuthentication: true,
    authenticationPrompt: "Unlock Secrets",
    keychainAccessible: WHEN_PASSCODE_SET_THIS_DEVICE_ONLY,
  });
}

/** Asks for Face ID or a fingerprint. Throws when the person cancels or the biometrics changed. */
export async function loadLocalKey() {
  const value = await getItemAsync(LOCAL_KEY, {
    requireAuthentication: true,
    authenticationPrompt: "Unlock Secrets",
    keychainAccessible: WHEN_PASSCODE_SET_THIS_DEVICE_ONLY,
  });
  return value ? fromB64url(value) : null;
}

export async function forgetLocalKey() {
  await deleteItemAsync(LOCAL_KEY, { requireAuthentication: true });
}

export type Device = { deviceId: string; privateKey: string };

export async function loadDevice(): Promise<Device | null> {
  const raw = await getItemAsync(DEVICE);
  return raw ? (JSON.parse(raw) as Device) : null;
}

export async function saveDevice(device: Device) {
  await setItemAsync(DEVICE, JSON.stringify(device), {
    keychainAccessible: WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

export async function forgetAll() {
  await deleteItemAsync(SECRET_KEY);
  await deleteItemAsync(LOCAL_KEY, { requireAuthentication: true }).catch(
    () => undefined,
  );
  await deleteItemAsync(DEVICE);
}
