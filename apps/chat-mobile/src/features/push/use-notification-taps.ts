import { useEffect } from "react";
import {
  clearLastNotificationResponse,
  useLastNotificationResponse,
} from "expo-notifications";
import { router } from "expo-router";
import { syncNow } from "~/features/sync/engine";

/** A tap on a notice opens its channel, or its thread on top of the channel. */
export function useNotificationTaps(ready: boolean) {
  const response = useLastNotificationResponse();
  useEffect(() => {
    if (!ready || !response) return;
    clearLastNotificationResponse();
    const { channelId, threadId } =
      response.notification.request.content.data ?? {};
    if (typeof channelId !== "string") return;
    void syncNow();
    router.push({ pathname: "/c/[id]", params: { id: channelId } });
    if (typeof threadId === "string")
      router.push({
        pathname: "/thread/[id]",
        params: { id: threadId, channel: channelId },
      });
  }, [ready, response]);
}
