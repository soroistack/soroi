import type { TimerProps } from "~/features/live/timer-props";
import type { Data } from "~/features/sync/data";
import {
  AndroidNotificationPriority,
  dismissNotificationAsync,
  scheduleNotificationAsync,
} from "expo-notifications";
import { Platform } from "react-native";
import { clockOf, dayOf, entryMs, formatHours } from "~/features/clock/clock";
import { inExpoGo } from "~/features/live/expo-go";
import { onDataChange, currentData } from "~/features/sync/data";

export const TIMER_NOTIFICATION = "timer";

// Widgets and Live Activities need a development build. Expo Go has neither.
const native = inExpoGo
  ? null
  : (require("~/features/live/native") as typeof import("~/features/live/native"));

export function timerProps(data: Data, now = Date.now()): TimerProps {
  const running = data.running;
  const today = dayOf(new Date(now));
  const finished = data.entries
    .filter((entry) => entry.endedAt && dayOf(entry.startedAt) === today)
    .reduce((sum, entry) => sum + entryMs(entry, now), 0);
  const project = running?.projectId
    ? data.projects.find((item) => item.id === running.projectId)
    : null;
  return {
    running: Boolean(running),
    title: running ? running.description || "No description" : "",
    detail: project
      ? [project.name, project.client].filter(Boolean).join(" · ")
      : "",
    startedAt: running ? Date.parse(running.startedAt) : 0,
    since: running ? clockOf(running.startedAt) : "",
    today: formatHours(finished),
  };
}

// Android shows the running timer as a notification the person cannot swipe away, with Stop.
async function showAndroid(props: TimerProps) {
  if (!props.running) {
    await dismissNotificationAsync(TIMER_NOTIFICATION);
    return;
  }
  await scheduleNotificationAsync({
    identifier: TIMER_NOTIFICATION,
    content: {
      title: props.title,
      body: [`Since ${props.since}`, props.detail].filter(Boolean).join(" · "),
      sticky: true,
      autoDismiss: false,
      sound: false,
      priority: AndroidNotificationPriority.LOW,
      categoryIdentifier: TIMER_NOTIFICATION,
      data: { url: "/" },
    },
    trigger: { channelId: TIMER_NOTIFICATION },
  });
}

let shown = "";

function update() {
  const props = timerProps(currentData());
  const key = JSON.stringify(props);
  if (key === shown) return;
  shown = key;
  if (Platform.OS === "android") {
    void showAndroid(props).catch(() => undefined);
  }
  try {
    native?.showNative(props);
  } catch (error) {
    console.warn("Could not update the widget", error);
  }
}

/** Keeps the widget, the Live Activity and the Android notification in step with the timer. */
export function startSurfaces() {
  shown = "";
  update();
  return onDataChange(update);
}
