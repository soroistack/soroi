import { fromB64url, newKeypair, toB64url } from "@soroi/secrets-crypto";
import { randomUUID } from "expo-crypto";
import { deviceName, modelName } from "expo-device";
import { Platform } from "react-native";
import { e2e } from "~/features/api/e2e";
import { loadDevice, saveDevice } from "~/features/unlock/secure";

let registered: Promise<string> | null = null;

/**
 * Makes this phone's device id and key once, and registers them with the server (SPEC.md "Device list").
 * The server only pairs a registered device, so pairing waits for this.
 */
export function ensureDevice() {
  registered ??= register().catch((error: unknown) => {
    registered = null;
    throw error;
  });
  return registered;
}

/** Sign-out removes the device from SecureStore, so the next sign-in registers a new one. */
export function forgetDeviceRegistration() {
  registered = null;
}

async function register() {
  let device = await loadDevice();
  if (!device) {
    device = {
      deviceId: randomUUID(),
      privateKey: toB64url(newKeypair().privateKey),
    };
    await saveDevice(device);
  }
  const ios = Platform.OS === "ios";
  await e2e.registerDevice({
    deviceId: device.deviceId,
    name: (deviceName ?? modelName ?? (ios ? "iPhone" : "Android phone")).slice(
      0,
      80,
    ),
    platform: ios ? "ios" : "android",
    devicePublic: toB64url(newKeypair(fromB64url(device.privateKey)).publicKey),
  });
  return device.deviceId;
}
