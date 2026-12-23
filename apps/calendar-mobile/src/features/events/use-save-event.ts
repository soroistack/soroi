import type { EventFields, VisibleCalendar } from "~/features/api/types";
import { notificationAsync, NotificationFeedbackType } from "expo-haptics";
import { router } from "expo-router";
import { Alert } from "react-native";
import { useCreateEvent, useUpdateEvent } from "~/features/api/queries";

/** Saves a new event, or the whole series of `eventId`, and closes the sheet. */
export function useSaveEvent(eventId: string | undefined) {
  const create = useCreateEvent();
  const update = useUpdateEvent();
  const options = {
    onSuccess: () => {
      void notificationAsync(NotificationFeedbackType.Success);
      router.back();
    },
    onError: (error: Error) => Alert.alert("Could not save", error.message),
  };

  function save(fields: EventFields) {
    if (eventId) update.mutate({ ...fields, eventId }, options);
    else create.mutate(fields, options);
  }

  return { save, busy: create.isPending || update.isPending };
}

/** The first own calendar that is shown, so a new event lands where the person looks. */
export function defaultCalendarId(calendars: VisibleCalendar[]) {
  const own = calendars.filter(
    (calendar) => calendar.role === "owner" && !calendar.feed,
  );
  return (
    own.find((calendar) => calendar.active)?.id ??
    own[0]?.id ??
    calendars[0]?.id ??
    ""
  );
}
