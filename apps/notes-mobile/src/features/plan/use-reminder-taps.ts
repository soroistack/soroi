import { useEffect, useRef } from "react";
import {
  clearLastNotificationResponseAsync,
  DEFAULT_ACTION_IDENTIFIER,
  useLastNotificationResponse,
} from "expo-notifications";
import { router } from "expo-router";
import { getPage } from "~/features/store/db";

/** A tap on a reminder opens its page, also when the tap started the app. */
export function useReminderTaps(ready: boolean) {
  const response = useLastNotificationResponse();
  const opened = useRef<string | null>(null);
  useEffect(() => {
    if (!ready || !response) return;
    if (response.actionIdentifier !== DEFAULT_ACTION_IDENTIFIER) return;
    const key = response.notification.request.identifier;
    const pageId = response.notification.request.content.data?.pageId;
    if (opened.current === key || typeof pageId !== "string") return;
    opened.current = key;
    void clearLastNotificationResponseAsync();
    if (getPage(pageId))
      router.push({ pathname: "/page/[id]", params: { id: pageId } });
  }, [ready, response]);
}
