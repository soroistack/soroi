import Constants from "expo-constants";
import {
  getExpoPushTokenAsync,
  registerTaskAsync,
  unregisterTaskAsync,
} from "expo-notifications";
import { Platform } from "react-native";
import { call } from "~/features/api/client";
import { setPushState } from "~/features/tracking/state";
import { PING_TASK } from "~/features/tracking/task-names";

// A viewer who opens the map makes the server send a silent push. The phone answers with one
// fresh fix. The push needs no notification permission: it shows nothing.

function projectId(): string | undefined {
  const extra = Constants.expoConfig?.extra as
    | { eas?: { projectId?: string } }
    | undefined;
  return Constants.easConfig?.projectId ?? extra?.eas?.projectId;
}

export async function registerPush() {
  const platform = Platform.OS === "ios" ? "ios" : "android";
  const id = projectId();
  if (!id) {
    setPushState("no-project");
    await call("POST", "device", { pushToken: null, platform });
    return;
  }
  try {
    const token = await getExpoPushTokenAsync({ projectId: id });
    await registerTaskAsync(PING_TASK);
    await call("POST", "device", { pushToken: token.data, platform });
    setPushState("on");
  } catch {
    setPushState("failed");
  }
}

export async function unregisterPush() {
  setPushState("off");
  await unregisterTaskAsync(PING_TASK).catch(() => null);
}
