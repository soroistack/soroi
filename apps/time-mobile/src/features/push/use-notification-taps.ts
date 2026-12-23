import { useEffect } from "react";
import {
  clearLastNotificationResponse,
  useLastNotificationResponse,
} from "expo-notifications";
import { router } from "expo-router";
import { stopTimer } from "~/features/timer/actions";

/** Stop on the timer notification stops the timer. A tap on a question notice opens the question. */
export function useNotificationTaps(ready: boolean) {
  const response = useLastNotificationResponse();
  useEffect(() => {
    if (!ready || !response) return;
    clearLastNotificationResponse();
    if (response.actionIdentifier === "stop") {
      stopTimer();
      return;
    }
    const questionId = response.notification.request.content.data?.questionId;
    if (typeof questionId === "string") {
      router.push({ pathname: "/question/[id]", params: { id: questionId } });
    }
  }, [ready, response]);
}
