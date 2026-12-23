import Constants from "expo-constants";
import { isDevice } from "expo-device";
import {
  AndroidImportance,
  dismissAllNotificationsAsync,
  dismissNotificationAsync,
  getExpoPushTokenAsync,
  getPresentedNotificationsAsync,
  requestPermissionsAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
  unregisterForNotificationsAsync,
} from "expo-notifications";
import { Platform } from "react-native";
import { setPushState } from "~/features/push/push-state";
import { mutate } from "~/features/sync/api";

let openChannel: string | null = null;

// A message in the channel on the screen needs no banner.
setNotificationHandler({
  handleNotification: async ({ request }) => {
    const show = request.content.data?.channelId !== openChannel;
    return {
      shouldShowBanner: show,
      shouldShowList: show,
      shouldPlaySound: show,
      shouldSetBadge: false,
    };
  },
});

/**
 * Asks once for permission and gives the phone's push token to Chat. It needs a build with an EAS
 * project and, on Android, Firebase keys. Without them the app works and only the notices are missing.
 */
export async function startPush() {
  if (Platform.OS === "android")
    await setNotificationChannelAsync("messages", {
      name: "Mentions and direct messages",
      importance: AndroidImportance.HIGH,
    });
  const { granted } = await requestPermissionsAsync();
  if (!granted) return setPushState("denied");
  const projectId = Constants.easConfig?.projectId;
  if (!isDevice || !projectId) return setPushState("unavailable");
  try {
    const { data } = await getExpoPushTokenAsync({ projectId });
    await mutate("push.register", { token: data });
    setPushState("on");
  } catch (error) {
    console.warn("No push notices", error);
    setPushState("unavailable");
  }
}

/**
 * The phone stops getting notices, also when it signs out without a connection. An earlier start of
 * the app may have registered the phone, so this always asks the server.
 */
export async function stopPush() {
  setPushState("unknown");
  await Promise.allSettled([
    mutate("push.unregister", null),
    unregisterForNotificationsAsync(),
    dismissAllNotificationsAsync(),
  ]);
}

/** Clears the channel's notices from the phone's list, and holds back new ones while it is open. */
export async function showChannel(channelId: string | null) {
  openChannel = channelId;
  if (!channelId) return;
  for (const { request } of await getPresentedNotificationsAsync())
    if (request.content.data?.channelId === channelId)
      await dismissNotificationAsync(request.identifier);
}
