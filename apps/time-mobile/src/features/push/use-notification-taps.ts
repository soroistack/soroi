import { useEffect } from "react";
import {
  clearLastNotificationResponse,
  useLastNotificationResponse,
} from "expo-notifications";
import { router } from "expo-router";
import { stopEntry } from "~/features/timer/actions";

/** Stop on the timer notification stops the timer. A tap on a question notice opens the question. */
export function useNotificationTaps(ready: boolean) {
  const response = useLastNotificationResponse();
  useEffect(() => {
    if (!ready || !response) return;
    clearLastNotificationResponse();
    const data = response.notification.request.content.data;
    if (response.actionIdentifier === "stop") {
      if (typeof data?.entryId === "string") stopEntry(data.entryId);
      return;
    }
    const questionId = data?.questionId;
    if (typeof questionId === "string") {
      router.push({ pathname: "/question/[id]", params: { id: questionId } });
    }
  }, [ready, response]);
}
