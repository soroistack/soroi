import type { LocationObject } from "expo-location";
import { GeofencingEventType } from "expo-location";
import { BackgroundNotificationTaskResult } from "expo-notifications";
import { defineTask } from "expo-task-manager";
import { isFixRequest } from "~/features/tracking/plan";
import {
  FENCE_TASK,
  MOVE_TASK,
  PING_TASK,
} from "~/features/tracking/task-names";
import { onFenceExit, onMoves, onPing } from "~/features/tracking/tracker";

// The background tasks. `index.ts` loads this file first: the system may start the app
// only to run one of them, without any screen.

defineTask<{ eventType: GeofencingEventType }>(
  FENCE_TASK,
  async ({ data, error }) => {
    if (error || data.eventType !== GeofencingEventType.Exit) return;
    await onFenceExit().catch(() => null);
  },
);

defineTask<{ locations: LocationObject[] }>(
  MOVE_TASK,
  async ({ data, error }) => {
    if (error) return;
    await onMoves(data.locations).catch(() => null);
  },
);

defineTask(PING_TASK, async ({ data }) => {
  if (!isFixRequest(data)) return BackgroundNotificationTaskResult.NoData;
  await onPing().catch(() => null);
  return BackgroundNotificationTaskResult.NewData;
});
