import Constants from "expo-constants";
import { isDevice } from "expo-device";
import {
  AndroidImportance,
  getExpoPushTokenAsync,
  requestPermissionsAsync,
  setNotificationCategoryAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
} from "expo-notifications";
import { Platform } from "react-native";
import { inExpoGo } from "~/features/live/expo-go";
import { TIMER_NOTIFICATION } from "~/features/live/surfaces";
import { setValue } from "~/features/store/db";
import { syncSoon } from "~/features/sync/engine";

// While the app is open, a new answer shows as a banner. The timer notification only sits in the list.
setNotificationHandler({
  handleNotification: async (notification) => {
    const timer = notification.request.identifier === TIMER_NOTIFICATION;
    return {
      shouldShowBanner: !timer,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    };
  },
});

/**
 * Sets up the timer notification and asks once for permission. With a build that has an EAS
 * project, it also sends the phone's push token, so new question messages reach the phone.
 */
export async function setUpNotifications() {
  if (Platform.OS === "android") {
    await setNotificationChannelAsync(TIMER_NOTIFICATION, {
      name: "Running timer",
      importance: AndroidImportance.LOW,
      sound: null,
      showBadge: false,
    });
    await setNotificationChannelAsync("default", {
      name: "Questions about hours",
      importance: AndroidImportance.HIGH,
    });
  }
  await setNotificationCategoryAsync(TIMER_NOTIFICATION, [
    {
      identifier: "stop",
      buttonTitle: "Stop",
      options: { opensAppToForeground: true },
    },
  ]);
  const { granted } = await requestPermissionsAsync();
  // Expo Go on Android has no remote push. A simulator has no push token.
  if (!granted || !isDevice || (inExpoGo && Platform.OS === "android")) return;
  const projectId =
    Constants.easConfig?.projectId ??
    (Constants.expoConfig?.extra?.eas as { projectId?: string } | undefined)
      ?.projectId;
  if (!projectId) return;
  const token = await getExpoPushTokenAsync({ projectId });
  setValue("pushToken", token.data);
  syncSoon();
}
