import type { AlarmPermissions } from "~/features/alarms/native";
import { useCallback, useEffect, useState } from "react";
import { AppState, PermissionsAndroid, Platform } from "react-native";
import {
  alarmPermissions,
  alarmsAvailable,
  openAlarmSettings,
  requestAlarmPermissions,
} from "~/features/alarms/native";

export type AlarmIssue = {
  key: string;
  title: string;
  detail: string;
  action: string;
  fix: () => Promise<void>;
};

async function askNotifications() {
  if (Platform.OS !== "android" || Platform.Version < 33) {
    openAlarmSettings("notifications");
    return;
  }
  // Allowed, but the "Ringing alarms" category is off or quiet: only the settings can change that.
  if (await PermissionsAndroid.check("android.permission.POST_NOTIFICATIONS")) {
    openAlarmSettings("notifications");
    return;
  }
  const result = await PermissionsAndroid.request(
    "android.permission.POST_NOTIFICATIONS",
  );
  if (result === "never_ask_again") openAlarmSettings("notifications");
}

/** Asks for what an alarm needs to ring, the first time the person saves one. */
export async function askAlarmPermissions() {
  if (Platform.OS === "android") {
    if (Platform.Version >= 33)
      await PermissionsAndroid.request("android.permission.POST_NOTIFICATIONS");
    return;
  }
  await requestAlarmPermissions();
}

function issuesFor(state: AlarmPermissions | null): AlarmIssue[] {
  if (!alarmsAvailable)
    return [
      {
        key: "build",
        title: "Alarms need the full app",
        detail:
          "This preview cannot ring. Install the development build to set alarms.",
        action: "",
        fix: async () => {},
      },
    ];
  if (!state) return [];
  const issues: AlarmIssue[] = [];
  if (state.alarms !== "granted")
    issues.push({
      key: "alarms",
      title: "Alarms are off",
      detail: "Allow Clock to ring alarms, also in silent mode and Focus.",
      action: state.alarms === "denied" ? "Settings" : "Allow",
      fix: async () => {
        if (state.alarms === "denied") openAlarmSettings("app");
        else await requestAlarmPermissions();
      },
    });
  if (!state.notifications)
    issues.push({
      key: "notifications",
      title: "Notifications are off",
      detail: "A ringing alarm shows as a notification with Stop and Snooze.",
      action: "Allow",
      fix: askNotifications,
    });
  if (!state.fullScreen)
    issues.push({
      key: "fullScreen",
      title: "Full-screen alarms are off",
      detail: "Without it, a ringing alarm does not open over the lock screen.",
      action: "Settings",
      fix: async () => openAlarmSettings("fullScreen"),
    });
  if (!state.exactAlarms)
    issues.push({
      key: "exactAlarms",
      title: "Exact alarms are off",
      detail: "Without it, alarms can ring some minutes late.",
      action: "Settings",
      fix: async () => openAlarmSettings("exactAlarms"),
    });
  return issues;
}

/** What stops alarms from ringing on time. Checks again each time the app comes to the front. */
export function useAlarmIssues() {
  const [state, setState] = useState<AlarmPermissions | null>(null);
  const refresh = useCallback(() => {
    void alarmPermissions().then(setState);
  }, []);

  useEffect(() => {
    refresh();
    const subscription = AppState.addEventListener("change", (next) => {
      if (next === "active") refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  return { issues: issuesFor(state), refresh };
}
