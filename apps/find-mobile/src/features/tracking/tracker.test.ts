import { beforeEach, describe, expect, it, vi } from "vitest";
import { signIn } from "~/features/account/session";
import {
  isSharing,
  lastSent,
  queued,
  setSharing,
} from "~/features/tracking/state";
import {
  forgetTracking,
  onFenceExit,
  onOpen,
  onPing,
  startSharing,
  stopSharing,
} from "~/features/tracking/tracker";

// The phone's modules, as small fakes. The server is `answer`.
const phone = vi.hoisted(() => ({
  store: new Map<string, string>(),
  steps: [] as string[],
  fence: null as null | { latitude: number },
  answer: (path: string, body: unknown): Response | null => {
    void path;
    void body;
    return null;
  },
  position: null as null | { coords: object; timestamp: number },
  locate: () => {},
}));

vi.mock("react-native", () => ({ Platform: { OS: "ios" } }));
vi.mock("expo-constants", () => ({ default: {} }));
vi.mock("expo-battery", () => ({ getBatteryLevelAsync: async () => 0.8 }));
vi.mock("expo-secure-store", () => ({
  AFTER_FIRST_UNLOCK: 0,
  getItemAsync: async (key: string) => phone.store.get(key) ?? null,
  setItemAsync: async (key: string, value: string) =>
    void phone.store.set(key, value),
  deleteItemAsync: async (key: string) => void phone.store.delete(key),
}));
vi.mock("expo-sqlite/kv-store", () => ({
  Storage: {
    getItemSync: (key: string) => phone.store.get(key) ?? null,
    setItemSync: (key: string, value: string) =>
      void phone.store.set(key, value),
    removeItemSync: (key: string) => void phone.store.delete(key),
  },
}));
vi.mock("expo-notifications", () => ({
  unregisterTaskAsync: async () => null,
}));
vi.mock("expo-location", () => {
  const granted = async () => ({ granted: true });
  return {
    Accuracy: { Balanced: 3, High: 4 },
    MotionActivityConfidence: { Medium: 1 },
    getBackgroundPermissionsAsync: granted,
    requestBackgroundPermissionsAsync: granted,
    requestForegroundPermissionsAsync: granted,
    requestMotionActivityPermissionsAsync: granted,
    getMotionActivityPermissionsAsync: async () => ({ granted: false }),
    getCurrentPositionAsync: async () => {
      phone.locate();
      if (!phone.position) throw new Error("No location");
      return phone.position;
    },
    getLastKnownPositionAsync: async () => at(59.41),
    hasStartedGeofencingAsync: async () => phone.fence !== null,
    hasStartedLocationUpdatesAsync: async () => false,
    startGeofencingAsync: async (
      _: string,
      [region]: [{ latitude: number }],
    ) => {
      phone.steps.push("fence");
      phone.fence = region;
    },
    stopGeofencingAsync: async () => void (phone.fence = null),
  };
});

// iOS reports the time with a fraction of a millisecond.
const at = (latitude: number) => ({
  coords: { latitude, longitude: 24.75, accuracy: 20 },
  timestamp: Date.now() + 0.123,
});

const json = (data: unknown, status = 200) => Response.json(data, { status });
const kept = () => json({ paused: false, kept: true });

beforeEach(async () => {
  phone.store.clear();
  phone.steps = [];
  phone.fence = null;
  phone.position = at(59.4);
  phone.locate = () => {};
  phone.answer = kept;
  vi.stubGlobal("fetch", async (url: string, init: { body?: string }) => {
    const path = url.split("/api/find/")[1]!;
    phone.steps.push(path);
    const answer = phone.answer(path, JSON.parse(init.body ?? "null"));
    if (!answer) throw new TypeError("Network request failed");
    return answer;
  });
  await signIn({ base: "http://map", token: "mf_a", email: "mari@soroi.test" });
  setSharing(true);
});

describe("tracker", () => {
  it("sends whole milliseconds, as the server wants them", async () => {
    let time = 0;
    phone.answer = (_, body) => {
      time = (body as { fixes: { time: number }[] }).fixes[0]!.time;
      return kept();
    };
    await onFenceExit();
    expect(time).toBeGreaterThan(0);
    expect(Number.isInteger(time)).toBe(true);
  });

  it("puts the next fence up before the upload, also without a new fix", async () => {
    phone.position = null;
    await onFenceExit();
    expect(phone.fence?.latitude).toBe(59.41);
    expect(phone.steps).toEqual(["fence", "fixes"]);
  });

  it("drops fixes the server refuses, and keeps them without a network", async () => {
    phone.answer = () => null;
    await onFenceExit();
    expect(queued()).toHaveLength(1);
    phone.answer = () => json({ error: "Bad request." }, 400);
    await onFenceExit();
    expect(queued()).toEqual([]);
  });

  it("stops when sharing was turned off from another phone", async () => {
    phone.answer = () => json({ paused: true, kept: false });
    await onFenceExit();
    expect(isSharing()).toBe(false);
    expect(phone.fence).toBeNull();
  });

  it("does not count a fix that the server did not keep as sent", async () => {
    phone.answer = () => json({ paused: false, kept: false });
    await onOpen();
    expect(lastSent()).toBeNull();
  });

  it("leaves nothing for the next account when the token is refused", async () => {
    phone.answer = () => null;
    await onFenceExit();
    phone.answer = () => json({ error: "Sign in again." }, 401);
    await onFenceExit();
    expect(isSharing()).toBe(false);
    expect(queued()).toEqual([]);
    expect(phone.fence).toBeNull();
  });

  it("sends nothing when sharing is turned off while the phone looks for a fix", async () => {
    phone.locate = () => setSharing(false);
    await onPing();
    expect(phone.steps).toEqual([]);
    expect(phone.fence).toBeNull();
  });

  it("turns sharing off on the server at the next ping when it could not before", async () => {
    phone.answer = () => null;
    await expect(stopSharing()).rejects.toThrow("No connection");
    expect(isSharing()).toBe(false);
    phone.steps = [];
    phone.answer = () => json({ ok: true });
    await onPing();
    expect(phone.steps).toEqual(["pause"]);
  });

  it("does not start when the server did not hear about it", async () => {
    setSharing(false);
    phone.answer = () => null;
    await expect(startSharing()).rejects.toThrow("No connection");
    expect(isSharing()).toBe(false);
  });

  it("says so when the server could not forget the location on sign-out", async () => {
    phone.answer = () => null;
    await expect(forgetTracking()).rejects.toThrow("No connection");
  });
});
