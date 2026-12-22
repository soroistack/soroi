import {
  AndroidImportance,
  cancelAllScheduledNotificationsAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  SchedulableTriggerInputTypes,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
} from "expo-notifications";
import { Platform } from "react-native";
import { reminderAt, whenLabel } from "~/features/plan/plan";
import { listPages, onPagesChange } from "~/features/store/db";

// Reminders are local notifications. The phone plans them again after every page change, so a
// reminder set on the web or in Calendar rings here after the next sync.

const CHANNEL = "reminders";
// iOS keeps only 64 planned notifications per app.
const MAX = 60;

setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

async function channel() {
  if (Platform.OS !== "android") return;
  // Android 13 shows the permission prompt only after a channel exists.
  await setNotificationChannelAsync(CHANNEL, {
    name: "Reminders",
    importance: AndroidImportance.HIGH,
  });
}

/** Asks once for permission to notify. False when the person said no. */
export async function allowReminders() {
  await channel();
  const current = await getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  return (await requestPermissionsAsync()).granted;
}

async function plan() {
  if (!(await getPermissionsAsync()).granted) return;
  await channel();
  const now = Date.now();
  const due = listPages()
    .flatMap((page) => {
      const when = page.plan?.when ?? null;
      const at = reminderAt(when);
      if (!when || !at || at.getTime() <= now || page.plan?.done === true)
        return [];
      return [{ page, when, at }];
    })
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .slice(0, MAX);
  await cancelAllScheduledNotificationsAsync();
  for (const { page, when, at } of due) {
    await scheduleNotificationAsync({
      content: {
        title: page.title.trim() || "Untitled",
        body: whenLabel(when),
        data: { pageId: page.id },
      },
      trigger: {
        type: SchedulableTriggerInputTypes.DATE,
        date: at,
        channelId: CHANNEL,
      },
    });
  }
}

let queue = Promise.resolve();
let timer: ReturnType<typeof setTimeout> | null = null;

/** Plans the reminders again. Calls close together run once. */
export function replanReminders() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    queue = queue.then(plan).catch(() => {});
  }, 600);
}

export function startReminders() {
  replanReminders();
  onPagesChange(replanReminders);
}
